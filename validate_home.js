
const fs = require('fs');

const content = fs.readFileSync('d:\\Project\\tyescript\\rider-group-app\\src\\screen\\Home.tsx', 'utf8');
const lines = content.split('\n');

let stack = [];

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
                console.log(`Error: Unexpected '${char}' at line ${i + 1}:${j + 1}`);
                // Continue to find more errors or exit? Exit for now.
                process.exit(1);
            }
            const last = stack.pop();
            const expected = last.char === '{' ? '}' : last.char === '(' ? ')' : ']';
            if (char !== expected) {
                console.log(`Error: Mismatch at line ${i + 1}:${j + 1}. Expected '${expected}' (opened at ${last.line}:${last.col}) but found '${char}'`);
                process.exit(1);
            }
        }
    }
}

if (stack.length > 0) {
    const last = stack[stack.length - 1];
    console.log(`Error: Unclosed '${last.char}' at line ${last.line}:${last.col}`);
} else {
    console.log("No mismatches found.");
}
