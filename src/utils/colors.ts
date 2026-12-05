import { styleText } from 'node:util';

type Format = Parameters<typeof styleText>[0];

// Build logs are also sent to the portfolio's terminal: they are colored
// whatever the output stream supports.
function style(format: Format): (text: string) => string {
  return (text) => styleText(format, text, { validateStream: false });
}

export const bold = style('bold');
export const green = style('green');
export const red = style('red');
