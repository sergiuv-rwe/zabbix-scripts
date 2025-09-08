// Detect the most likely separator character
function detectSeparator(content, sampleLines = 5) {
    const lines = content.split('\n').filter(line => line.trim()).slice(0, sampleLines);
    if (lines.length === 0) return ';';
    
    const separators = [',', ';', '\t', '|', ':'];
    const scores = {};
    
    for (const sep of separators) {
        let score = 0;
        let consistentFieldCount = true;
        let expectedFields = null;
        
        for (const line of lines) {
            // Simple count without quote handling for detection
            const fieldCount = line.split(sep).length;
            
            if (expectedFields === null) {
                expectedFields = fieldCount;
            } else if (fieldCount !== expectedFields) {
                // Inconsistent field count - less likely to be the right separator
                consistentFieldCount = false;
                break;
            }
            
            // Higher score for more fields (more likely to be data)
            score += fieldCount;
        }
        
        if (consistentFieldCount && expectedFields > 1) {
            scores[sep] = score;
        }
    }
    
    // Return separator with highest score, default to semicolon
    const bestSep = Object.keys(scores).reduce((a, b) => scores[a] > scores[b] ? a : b, ';');
    return bestSep;
}

// Detect the most likely quote character
function detectQuote(content, separator, sampleLines = 5) {
    const lines = content.split('\n').filter(line => line.trim()).slice(0, sampleLines);
    if (lines.length === 0) return '"';
    
    const quotes = ['"', "'"];
    const scores = {};
    
    for (const quote of quotes) {
        let score = 0;
        
        for (const line of lines) {
            // Count occurrences of the quote character
            const quoteCount = (line.match(new RegExp(quote, 'g')) || []).length;
            
            // Even number of quotes suggests proper quoting
            if (quoteCount > 0 && quoteCount % 2 === 0) {
                score += quoteCount;
            }
            
            // Check for quoted fields containing the separator
            const quotedFields = line.match(new RegExp(`${quote}[^${quote}]*${separator}[^${quote}]*${quote}`, 'g'));
            if (quotedFields) {
                score += quotedFields.length * 2; // Bonus for fields with separators inside quotes
            }
        }
        
        scores[quote] = score;
    }
    
    // Return quote with highest score, default to double quote
    const bestQuote = Object.keys(scores).reduce((a, b) => scores[a] > scores[b] ? a : b, '"');
    return bestQuote;
}

// Custom CSV parser with proper quote handling and autodetection
function parseCSV(content, separator = null, enclosure = null) {
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length === 0) return [];
    
    // Auto-detect separator if not provided
    if (!separator) {
        separator = detectSeparator(content);
    }
    
    // Auto-detect enclosure if not provided
    if (!enclosure) {
        enclosure = detectQuote(content, separator);
    }
    
    // Parse a single line with proper quote handling
    function parseLine(line) {
        const fields = [];
        let currentField = '';
        let inQuotes = false;
        let i = 0;
        
        while (i < line.length) {
            const char = line[i];
            
            if (char === enclosure) {
                if (inQuotes && line[i + 1] === enclosure) {
                    // Escaped quote (double quote)
                    currentField += enclosure;
                    i += 2;
                } else {
                    // Toggle quote state
                    inQuotes = !inQuotes;
                    i++;
                }
            } else if (char === separator && !inQuotes) {
                // Field separator found outside quotes
                fields.push(currentField.trim());
                currentField = '';
                i++;
            } else {
                // Regular character
                currentField += char;
                i++;
            }
        }
        
        // Add the last field
        fields.push(currentField.trim());
        return fields;
    }
    
    // Parse headers
    const headers = parseLine(lines[0]).map(h => h.replace(/^["']|["']$/g, ''));
    const rows = [];
    
    // Parse data rows
    for (let i = 1; i < lines.length; i++) {
        const values = parseLine(lines[i]).map(v => v.replace(/^["']|["']$/g, ''));
        const row = {};
        headers.forEach((header, index) => {
            row[header] = values[index] || '';
        });
        rows.push(row);
    }
    
    return rows;
}

module.exports = { parseCSV };