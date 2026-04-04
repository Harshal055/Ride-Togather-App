
const fs = require('fs');
const path = require('path');

const filePath = 'd:\\Project\\tyescript\\rider-group-app\\src\\screen\\LocationSearchScreen.tsx';

if (!fs.existsSync(filePath)) {
    console.log(`Error: File not found ${filePath}`);
    process.exit(1);
}

console.log(`Checking ${path.basename(filePath)}...`);
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');
let stack = [];
let hasError = false;

for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let inComment = false;
    for (let j = 0; j < line.length; j++) {
        if (!inComment && j + 1 < line.length && line[j] === '/' && line[j + 1] === '/') {
            inComment = true;
        }
        if (inComment) continue;

        const char = line[j];
        if (char === '{' || char === '(' || char === '[') {
            stack.push({ char, line: i + 1, col: j + 1 });
        } else if (char === '}' || char === ')' || char === ']') {
            if (stack.length === 0) {
                console.log(`  Error: Unexpected '${char}' at line ${i + 1}:${j + 1}`);
                hasError = true;
            } else {
                const last = stack.pop();
                const expected = last.char === '{' ? '}' : last.char === '(' ? ')' : ']';
                if (char !== expected) {
                    console.log(`  Error: Mismatch at line ${i + 1}:${j + 1}. Expected '${expected}' but found '${char}'`);
                    hasError = true;
                }
            }
        }
    }
}

if (stack.length > 0) {
    const last = stack[stack.length - 1];
    console.log(`  Error: Unclosed '${last.char}' at line ${last.line}:${last.col}`);
    hasError = true;
} else {
    console.log(`  OK`);
}

if (hasError) process.exit(1);
else console.log("File passed syntax check.");
