function parseINI(content) {
    const lines = content.split('\n');
    const result = {};
    let currentSection = 'DEFAULT';
    
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex];
        const trimmedLine = line.trim();
        
        // Skip comments and empty lines
        if (trimmedLine.startsWith('#') || trimmedLine.startsWith(';') || trimmedLine === '') {
            continue;
        }
        
        // Check for section headers
        if (trimmedLine.startsWith('[') && trimmedLine.endsWith(']')) {
            currentSection = trimmedLine.slice(1, -1).trim();
            if (!currentSection) {
                console.warn(`Warning: Empty section name at line ${lineIndex + 1}`);
                continue;
            }
            result[currentSection] = {};
            continue;
        }
        
        // Parse key-value pairs
        const equalIndex = trimmedLine.indexOf('=');
        if (equalIndex !== -1) {
            const key = trimmedLine.substring(0, equalIndex).trim();
            let value = trimmedLine.substring(equalIndex + 1).trim();
            
            // Remove inline comments (after # or ;)
            const commentIndex = Math.min(
                value.indexOf('#') !== -1 ? value.indexOf('#') : value.length,
                value.indexOf(';') !== -1 ? value.indexOf(';') : value.length
            );
            if (commentIndex < value.length) {
                value = value.substring(0, commentIndex).trim();
            }
            
            // Unquote values (remove surrounding quotes)
            if ((value.startsWith('"') && value.endsWith('"')) || 
                (value.startsWith("'") && value.endsWith("'"))) {
                value = value.slice(1, -1);
            }
            
            if (!key) {
                console.warn(`Warning: Empty key at line ${lineIndex + 1}`);
                continue;
            }
            
            if (!result[currentSection]) {
                result[currentSection] = {};
            }
            result[currentSection][key] = value;
        } else {
            console.warn(`Warning: Invalid line format at line ${lineIndex + 1}: ${trimmedLine}`);
        }
    }
    
    return result;
}

module.exports = { parseINI };