#!/usr/bin/env python3
"""Local-only, allowlisted Podman bridge for the fam-agent-iwhi demonstration."""
import json, os, re, subprocess, threading, time, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs

ROOT=Path(os.environ.get('FAM_REPO', str(Path.home()/'projetos/fam-agent-iwhi'))).expanduser().resolve()
HERE=Path(__file__).resolve().parent
HOST='127.0.0.1'; PORT=int(os.environ.get('FAM_UI_PORT','8765'))
CONTAINERS=('mock-gateway-kong','mock-gateway-sensedia','cp-agent-kong','cp-agent-sensedia','cp-agent-sdk')
AGENTS=('cp-agent-kong','cp-agent-sensedia','cp-agent-sdk')
MOCKS=CONTAINERS[:2]
IMAGES={c:c for c in CONTAINERS}
RUNTIMES={'cp-agent-kong':'natura-gateway-e-commerce-kong','cp-agent-sensedia':'natura-gateway-payment-sensedia','cp-agent-sdk':'natura-gateway-payment-sensedia-sdk'}
LOCK=threading.Lock(); TASK={'running':False,'name':'','message':'','finished':None,'details':''}

def run(args, timeout=45, check=True):
    p=subprocess.run(args,cwd=ROOT,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout)
    if check and p.returncode: raise RuntimeError(f'{args[0]} {args[1]}: exit {p.returncode}: '+p.stdout[-600:])
    return p.stdout.strip()

def status():
    try:
        raw=json.loads(run(['podman','ps','-a','--format','json'],timeout=12))
        mapping={}
        for c in raw:
            for name in (c.get('Names') if isinstance(c.get('Names'),list) else [c.get('Names','')]):
                if name in CONTAINERS: mapping[name]={'state':c.get('State','unknown'),'status':c.get('Status','')}
        return {'containers':{name:mapping.get(name,{'state':'absent','status':''}) for name in CONTAINERS},'task':dict(TASK),'root':str(ROOT)}
    except Exception as e: return {'containers':{},'error':str(e),'task':dict(TASK),'root':str(ROOT)}

def env_ok():
    missing=[]
    for folder in ('agent-kong','agent-sensedia','agent-sdk'):
        f=ROOT/folder/'.env'
        if not f.is_file():missing.append(f'{folder}/.env');continue
        keys={line.split('=',1)[0].strip():line.split('=',1)[1].strip() for line in f.read_text(encoding='utf-8').splitlines() if '=' in line and not line.lstrip().startswith('#')}
        for k in ('CONTROL_PLANE_URL','CONTROL_PLANE_USERNAME','CONTROL_PLANE_PASSWORD'):
            if not keys.get(k):missing.append(f'{folder}/.env:{k}')
    return missing

def prerequisites():
    checks={}
    checks['repo']=ROOT.is_dir()
    if not checks['repo']:return checks
    try:checks['podman']=bool(run(['podman','--version'],timeout=10))
    except Exception:checks['podman']=False
    try:checks['machine']=run(['podman','info','--format','{{.Host.Arch}}'],timeout=12)!=''
    except Exception:checks['machine']=False
    checks['env']=not env_ok()
    checks['env_missing']=env_ok()
    for name,port in (('kong',8001),('sensedia',8002)):
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/'+('status' if name=='kong' else 'api-manager/api/v3/apis'),timeout=2) as r:checks[name+'_http']=r.status
        except Exception:checks[name+'_http']=None
    return checks

def build():
    if not ROOT.is_dir():raise RuntimeError('Repository not found: '+str(ROOT))
    missing=env_ok()
    if missing:raise RuntimeError('Missing credentials/configuration: '+', '.join(missing))
    TASK['details'] = '=== Compilando imagens locais ===\n'
    TASK['message'] = 'Verificando rede cp-demo...'
    if subprocess.run(['podman','network','exists','cp-demo'],cwd=ROOT).returncode:
        run(['podman','network','create','cp-demo'],timeout=30)
    for c in CONTAINERS:
        TASK['message'] = f'Compilando imagem: {c}...'
        TASK['details'] += f'Compilando {c}...\n'
        context=c if c in MOCKS else '.'
        out = run(['podman','build','-t',c,'-f',f'{c.replace("cp-agent-","agent-")}/Dockerfile' if c.startswith('cp-agent-') else f'{c}/Dockerfile',context],timeout=1200)
        last_lines = '\n'.join(out.splitlines()[-5:])
        TASK['details'] += f'{last_lines}\n\n'

def start_all():
    TASK['details'] = '=== Iniciando containers ===\n'
    for c in CONTAINERS:
        TASK['message'] = f'Removendo container antigo: {c}...'
        run(['podman','rm','-f',c],check=False)
    for c,port in zip(MOCKS,(8001,8002)):
        TASK['message'] = f'Iniciando mock gateway: {c}...'
        out = run(['podman','run','-d','--name',c,'--network','cp-demo','-p',f'{port}:{port}','--restart','always',c],timeout=60)
        TASK['details'] += f'Container {c} iniciado: {out[:12]}\n'
    for c in AGENTS:
        folder=c.replace('cp-agent-','agent-')
        TASK['message'] = f'Iniciando agente: {c}...'
        out = run(['podman','run','-d','--name',c,'--network','cp-demo','--restart','always','--env-file',f'{folder}/.env',c],timeout=60)
        TASK['details'] += f'Container {c} iniciado: {out[:12]}\n'

def delete_saas_runtimes():
    f = ROOT/'agent-sensedia'/'.env'
    if not f.is_file():
        for folder in ('agent-kong','agent-sensedia','agent-sdk'):
            if (ROOT/folder/'.env').is_file():
                f = ROOT/folder/'.env'
                break
    if not f.is_file():
        raise RuntimeError("No .env file found to authenticate with SaaS")
    keys = {line.split('=',1)[0].strip(): line.split('=',1)[1].strip() for line in f.read_text(encoding='utf-8').splitlines() if '=' in line and not line.lstrip().startswith('#')}
    url = keys.get('CONTROL_PLANE_URL')
    user = keys.get('CONTROL_PLANE_USERNAME')
    pwd = keys.get('CONTROL_PLANE_PASSWORD')
    if not (url and user and pwd):
        raise RuntimeError("Incomplete SaaS credentials in .env")
    import base64, urllib.error, ssl
    auth = base64.b64encode(f"{user}:{pwd}".encode()).decode()
    headers = {"Authorization": f"Basic {auth}", "User-Agent": "curl/7.68.0"}
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    for c in AGENTS:
        run(['podman','stop',c],check=False)
    deleted = []
    for r_id in RUNTIMES.values():
        req = urllib.request.Request(f"{url}/api/assetcatalog/v1/runtimes/{r_id}",method="DELETE",headers=headers)
        try:
            with urllib.request.urlopen(req,context=ctx,timeout=15) as r:
                deleted.append(f"{r_id} ({r.status})")
        except urllib.error.HTTPError as e:
            deleted.append(f"{r_id} ({e.code})")
        except Exception as e:
            deleted.append(f"{r_id} (error: {type(e).__name__})")
    for c in CONTAINERS:
        run(['podman','rm','-f',c],check=False)
    return f"SaaS Runtimes deleted: {', '.join(deleted)}. Local containers removed."

def action(name,container=None):
    if name=='prerequisites':return prerequisites()
    if name=='status':return status()
    if name=='build':build();return {'ok':True,'message':'Five images built'}
    if name=='up':
        build();start_all();return {'ok':True,'message':'Five containers started'}
    if name=='teardown':
        msg = delete_saas_runtimes()
        return {'ok':True,'message':msg}
    if name=='start':
        if container not in CONTAINERS:raise ValueError('Container not allowlisted')
        run(['podman','start',container]);return {'ok':True}
    if name=='stop':
        if container not in CONTAINERS:raise ValueError('Container not allowlisted')
        run(['podman','stop',container]);return {'ok':True}
    if name=='restart':
        if container not in CONTAINERS:raise ValueError('Container not allowlisted')
        run(['podman','restart',container]);return {'ok':True}
    if name in ('gateway-down','gateway-up'):
        if container not in MOCKS:raise ValueError('Only mock gateways support health toggle')
        port=8001 if container==MOCKS[0] else 8002
        req=urllib.request.Request(f'http://127.0.0.1:{port}/__mock/health',data=json.dumps({'up':name=='gateway-up'}).encode(),headers={'Content-Type':'application/json'},method='POST')
        with urllib.request.urlopen(req,timeout=8) as r:return {'ok':True,'status':r.status}
    if name=='remove-containers':
        for c in AGENTS+MOCKS:run(['podman','rm','-f',c],check=False)
        return {'ok':True,'message':'Demo containers removed; Control Plane runtimes and images preserved'}
    raise ValueError('Unsupported operation')

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,code,data,kind='application/json'):
        b=(json.dumps(data,ensure_ascii=False) if kind=='application/json' else data).encode()
        self.send_response(code);self.send_header('Content-Type',kind+'; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(b)
    def do_GET(self):
        if self.headers.get('Host') != f'{HOST}:{PORT}':return self.send(403,{'error':'Host rejected'})
        url=urlparse(self.path)
        if url.path=='/':return self.send(200,(HERE/'index.html').read_text(encoding='utf-8'), 'text/html')
        if url.path=='/api/status':return self.send(200,status())
        if url.path=='/api/prerequisites':return self.send(200,prerequisites())
        if url.path=='/api/task':return self.send(200,dict(TASK))
        if url.path.startswith('/api/logs/'):
            c=url.path.rsplit('/',1)[-1]
            if c not in CONTAINERS:return self.send(400,{'error':'Container not allowlisted'})
            tail=min(500,max(1,int(parse_qs(url.query).get('tail',['100'])[0])))
            try:return self.send(200,{'container':c,'logs':run(['podman','logs','--timestamps','--tail',str(tail),c],timeout=20,check=False)[-70000:]})
            except Exception as e:return self.send(500,{'error':str(e)})
        return self.send(404,{'error':'Not found'})
    def do_POST(self):
        if self.headers.get('Host') != f'{HOST}:{PORT}':return self.send(403,{'error':'Host rejected'})
        if self.path!='/api/action':return self.send(404,{'error':'Not found'})
        if self.headers.get('Origin') not in (None,f'http://{HOST}:{PORT}'):return self.send(403,{'error':'Origin rejected'})
        if self.headers.get('Content-Type','').split(';')[0]!='application/json':return self.send(415,{'error':'JSON required'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if size<=0 or size>2048:return self.send(413,{'error':'Invalid request size'})
            body=json.loads(self.rfile.read(size));name=body.get('action');c=body.get('container')
            if name not in ('build','up','start','stop','restart','gateway-down','gateway-up','remove-containers','teardown'):return self.send(400,{'error':'Action not allowed'})
            if name in ('build','up','teardown'):
                if not LOCK.acquire(blocking=False):return self.send(409,{'error':'Another task is running'})
                TASK.update(running=True,name=name,message='Running',finished=None,details='')
                def work():
                    try:r=action(name,c);TASK['message']=r.get('message','Done')
                    except Exception as e:TASK['message']='ERROR: '+str(e)
                    finally:TASK['running']=False;TASK['finished']=time.time();LOCK.release()
                threading.Thread(target=work,daemon=True).start()
                return self.send(202,{'ok':True,'message':'Task started'})
            if LOCK.locked():return self.send(409,{'error':'Build/start in progress'})
            return self.send(200,action(name,c))
        except Exception as e:return self.send(400,{'error':str(e)})

if __name__=='__main__':
    print(f'FAM local bridge: http://{HOST}:{PORT} | repository: {ROOT}')
    ThreadingHTTPServer((HOST,PORT),Handler).serve_forever()
