export function formatMetricValue(value: any): string {
  if (value === null || value === undefined) {
    return 'N/A';
  }
  if (typeof value === 'number') {
    return value.toLocaleString();
  }
  return String(value);
}

export function printHeader(text: string): void {
  console.log('\n' + '='.repeat(60));
  console.log(`  ${text}`);
  console.log('='.repeat(60));
}

export function printSubHeader(text: string): void {
  console.log('\n' + '-'.repeat(60));
  console.log(`  ${text}`);
  console.log('-'.repeat(60));
}

export function printError(message: string): void {
  console.error('\n❌ ERRO:', message);
}

export function printSuccess(message: string): void {
  console.log('\n✅ ', message);
}

export function printJSON(data: any, indent: number = 2): void {
  console.log(JSON.stringify(data, null, indent));
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString('pt-BR');
}
