
const fs = require('fs');

const content = fs.readFileSync('d:\\Project\\tyescript\\rider-group-app\\src\\screen\\Home.tsx', 'utf8');

let braceCount = 0;
let parenCount = 0;
let lines = content.split('\n');

for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let char of line) {
        if (char === '{') braceCount++;
        if (char === '}') braceCount--;
        if (char === '(') parenCount++;
        if (char === ')') parenCount--;
    }
}

console.log(`Braces: ${braceCount}`);
console.log(`Parens: ${parenCount}`);

if (braceCount !== 0) console.log("MISMATCHED BRACES!");
if (parenCount !== 0) console.log("MISMATCHED PARENS!");
