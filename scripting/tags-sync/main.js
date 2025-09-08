const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const url = require('url');

// Custom CSV parser
function parseCSV(content, separator = ';') {
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length === 0) return [];
    
    const headers = lines[0].split(separator).map(h => h.trim());
    const rows = [];
    
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(separator).map(v => v.trim());
        const row = {};
        headers.forEach((header, index) => {
            row[header] = values[index] || '';
        });
        rows.push(row);
    }
    
    return rows;
}

// Custom INI parser
function parseINI(content) {
    const lines = content.split('\n');
    const result = {};
    let currentSection = 'DEFAULT';
    
    for (const line of lines) {
        const trimmedLine = line.trim();
        
        // Skip comments and empty lines
        if (trimmedLine.startsWith('#') || trimmedLine.startsWith(';') || trimmedLine === '') {
            continue;
        }
        
        // Check for section headers
        if (trimmedLine.startsWith('[') && trimmedLine.endsWith(']')) {
            currentSection = trimmedLine.slice(1, -1);
            result[currentSection] = {};
            continue;
        }
        
        // Parse key-value pairs
        const equalIndex = trimmedLine.indexOf('=');
        if (equalIndex !== -1) {
            const key = trimmedLine.substring(0, equalIndex).trim();
            const value = trimmedLine.substring(equalIndex + 1).trim();
            
            if (!result[currentSection]) {
                result[currentSection] = {};
            }
            result[currentSection][key] = value;
        }
    }
    
    return result;
}

// Custom HTTP client
function makeRequest(options, data) {
    return new Promise((resolve, reject) => {
        const urlObj = url.parse(options.url);
        const isHttps = urlObj.protocol === 'https:';
        const client = isHttps ? https : http;
        
        const requestOptions = {
            hostname: urlObj.hostname,
            port: urlObj.port || (isHttps ? 443 : 80),
            path: urlObj.path,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
                ...options.headers
            }
        };
        
        const req = client.request(requestOptions, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(responseData);
                    resolve(parsed);
                } catch (e) {
                    reject(new Error(`Failed to parse response: ${e.message}`));
                }
            });
        });
        
        req.on('error', (err) => {
            reject(err);
        });
        
        req.write(data);
        req.end();
    });
}

// Simple logger
class Logger {
    constructor(logFile = null) {
        this.logFile = logFile;
    }
    
    log(level, message) {
        const timestamp = new Date().toISOString();
        const logMessage = `${timestamp} - ${level.toUpperCase()} - ${message}`;
        
        console.log(logMessage);
        
        if (this.logFile) {
            fs.appendFileSync(this.logFile, logMessage + '\n');
        }
    }
    
    info(message) { this.log('INFO', message); }
    warn(message) { this.log('WARN', message); }
    error(message) { this.log('ERROR', message); }
}

// Polyfill for Object.fromEntries (not available in Node 12)
function objectFromEntries(entries) {
    const obj = {};
    for (const [key, value] of entries) {
        obj[key] = value;
    }
    return obj;
}

class DataProcessor {
    constructor(apiEndpoint, authToken) {
        this.apiEndpoint = apiEndpoint;
        this.headers = {
            'Authorization': `Bearer ${authToken}`
        };
    }

    async getGroup(groupName) {
        try {
            const payload = {
                jsonrpc: '2.0',
                method: 'hostgroup.get',
                params: {
                    output: 'extend',
                    filter: { name: groupName }
                },
                id: 1
            };
            
            const response = await makeRequest({
                url: this.apiEndpoint,
                headers: this.headers
            }, JSON.stringify(payload));
            
            const result = response.result || [];
            if (result.length > 0) {
                return result[0].groupid;
            }
            return null;
        } catch (e) {
            logger.error(`Error getting group ID for ${groupName}: ${e}`);
            throw e;
        }
    }

    async getHosts(groupId) {
        try {
            const payload = {
                jsonrpc: '2.0',
                method: 'host.get',
                params: {
                    groupids: groupId,
                    output: ['name', 'host'],
                    selectTags: ['tag', 'value']
                },
                id: 1
            };
            
            const response = await makeRequest({
                url: this.apiEndpoint,
                headers: this.headers
            }, JSON.stringify(payload));
            
            return response;
        } catch (e) {
            logger.error(`Error getting records for group ID ${groupId}: ${e}`);
            throw e;
        }
    }

    async updateRecord(recordId, updatedTags) {
        try {
            const payload = {
                jsonrpc: '2.0',
                method: 'host.update',
                params: {
                    hostid: recordId,
                    tags: updatedTags
                },
                id: 1
            };
            
            const response = await makeRequest({
                url: this.apiEndpoint,
                headers: this.headers
            }, JSON.stringify(payload));
            
            return response;
        } catch (e) {
            logger.error(`Error updating record ${recordId}: ${e}`);
            throw e;
        }
    }
}

// Global logger instance
let logger = new Logger();

// Process a single CSV file
async function processCSVFile(processor, csvConfig, fileIndex, totalFiles) {
    const CSV_FILE_PATH = csvConfig.csv_file_path;
    const CSV_SEPARATOR = csvConfig.csv_separator || ';';
    const TAG_PREFIX = csvConfig.tag_prefix || 'tag_';
    const TEST_MODE_ROWS = parseInt(csvConfig.test_mode_rows || '0', 10);

    logger.info(`Processing CSV file ${fileIndex + 1}/${totalFiles}: ${CSV_FILE_PATH}`);
    
    // Read CSV file
    let rows = [];
    try {
        const csvContent = fs.readFileSync(CSV_FILE_PATH, 'utf-8');
        rows = parseCSV(csvContent, CSV_SEPARATOR);
        
        if (TEST_MODE_ROWS > 0) {
            rows = rows.slice(0, TEST_MODE_ROWS);
        }
        
        logger.info(`Successfully loaded CSV with ${rows.length} rows`);
    } catch (e) {
        logger.error(`Error reading CSV file: ${e}`);
        return;
    }

    // Process each row
    for (let [index, row] of rows.entries()) {
        logger.info(`Processing row ${index + 1}/${rows.length} - Group: ${row.groupname}`);
        let groupId = null;
        try {
            groupId = await processor.getGroup(row.groupname);
            if (!groupId) {
                logger.warn(`No group ID found for ${row.groupname}, skipping...`);
                continue;
            }
            const records = await processor.getHosts(groupId);
            const result = records.result || [];
            logger.info(`Found ${result.length} hosts in group`);

            // Find all columns that start with TAG_PREFIX and create tags array
            const newTags = [];
            const tagColumns = Object.keys(row).filter(col => col.startsWith(TAG_PREFIX));
            for (const tagCol of tagColumns) {
                const tagName = tagCol.slice(TAG_PREFIX.length).toUpperCase();
                newTags.push({ tag: tagName, value: String(row[tagCol]) });
            }
            logger.info(`New tags: ${JSON.stringify(newTags)}`);

            const updateTagNames = newTags.map(t => t.tag);
            const newTagsDict = objectFromEntries(newTags.map(t => [t.tag, t.value]));

            for (const record of result) {
                const existingTags = record.tags || [];
                const existingTagsDict = objectFromEntries(existingTags.map(t => [t.tag, t.value]));
                let needsUpdate = false;
                for (const [tag, value] of Object.entries(newTagsDict)) {
                    if (!(tag in existingTagsDict) || existingTagsDict[tag] !== value) {
                        needsUpdate = true;
                        break;
                    }
                }
                if (needsUpdate) {
                    const finalTags = existingTags.filter(t => !updateTagNames.includes(t.tag));
                    finalTags.push(...newTags);
                    logger.info(`Updating tags for host ${record.host}`);
                    await processor.updateRecord(record.hostid, finalTags);
                } else {
                    logger.info(`No tag updates needed for host ${record.host}`);
                }
            }
        } catch (e) {
            logger.error(`Error processing row ${index}: ${e}`);
            logger.error(`Row data: ${JSON.stringify(row)}`);
            logger.error(`Group ID: ${groupId}`);
            logger.error('Skipping to next row due to error');
            continue;
        }
    }
    logger.info(`Completed processing CSV file ${fileIndex + 1}/${totalFiles}`);
}

async function main(configPath = 'config.ini') {
    // Read config
    let config;
    try {
        const configContent = fs.readFileSync(configPath, 'utf-8');
        const parsedConfig = parseINI(configContent);
        config = parsedConfig.DEFAULT || {};
    } catch (e) {
        console.error(`Error reading configuration: ${e}`);
        return;
    }

    // Reconfigure logger if log_file is set
    if (config.log_file) {
        logger = new Logger(config.log_file);
    }

    const API_ENDPOINT = config.api_endpoint;
    const AUTH_TOKEN = config.auth_token;

    logger.info('Starting data processing script');
    logger.info(`Initializing DataProcessor with endpoint: ${API_ENDPOINT}`);
    const processor = new DataProcessor(API_ENDPOINT, AUTH_TOKEN);

    // Get all CSV configurations
    const csvConfigs = [];
    
    // Check for single CSV configuration (backward compatibility)
    if (config.csv_file_path) {
        csvConfigs.push({
            csv_file_path: config.csv_file_path,
            csv_separator: config.csv_separator || ';',
            tag_prefix: config.tag_prefix || 'tag_',
            test_mode_rows: parseInt(config.test_mode_rows || '0', 10)
        });
    }
    
    // Check for multiple CSV configurations
    let csvIndex = 1;
    while (config[`csv_file_path_${csvIndex}`]) {
        csvConfigs.push({
            csv_file_path: config[`csv_file_path_${csvIndex}`],
            csv_separator: config[`csv_separator_${csvIndex}`] || config.csv_separator || ';',
            tag_prefix: config[`tag_prefix_${csvIndex}`] || config.tag_prefix || 'tag_',
            test_mode_rows: parseInt(config[`test_mode_rows_${csvIndex}`] || config.test_mode_rows || '0', 10)
        });
        csvIndex++;
    }

    if (csvConfigs.length === 0) {
        logger.error('No CSV file configurations found in config.ini');
        logger.error('Please specify either csv_file_path or csv_file_path_1, csv_file_path_2, etc.');
        return;
    }

    logger.info(`Found ${csvConfigs.length} CSV file(s) to process`);

    // Process each CSV file
    for (let i = 0; i < csvConfigs.length; i++) {
        try {
            await processCSVFile(processor, csvConfigs[i], i, csvConfigs.length);
        } catch (e) {
            logger.error(`Error processing CSV file ${i + 1}: ${e}`);
            logger.error('Continuing with next file...');
        }
    }

    logger.info('Data processing script completed');
}

// Simple argument parser
function parseArgs() {
    const args = process.argv.slice(2);
    const options = {};
    
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--config' || args[i] === '-c') {
            if (i + 1 < args.length) {
                options.config = args[i + 1];
                i++;
            }
        } else if (args[i] === '--help' || args[i] === '-h') {
            console.log('Usage: node main.js [options]');
            console.log('Options:');
            console.log('  --config, -c <file>  Path to configuration file (default: config.ini)');
            console.log('  --help, -h           Show this help message');
            console.log('');
            console.log('Configuration file format:');
            console.log('  [DEFAULT]');
            console.log('  api_endpoint = http://your-api-endpoint');
            console.log('  auth_token = your-auth-token');
            console.log('  log_file = sync.log');
            console.log('');
            console.log('  # Single CSV file (backward compatibility)');
            console.log('  csv_file_path = /path/to/data.csv');
            console.log('  csv_separator = ;');
            console.log('  tag_prefix = tag_');
            console.log('  test_mode_rows = 0');
            console.log('');
            console.log('  # Multiple CSV files');
            console.log('  csv_file_path_1 = /path/to/data1.csv');
            console.log('  csv_separator_1 = ;');
            console.log('  tag_prefix_1 = tag_');
            console.log('  test_mode_rows_1 = 0');
            console.log('');
            console.log('  csv_file_path_2 = /path/to/data2.csv');
            console.log('  csv_separator_2 = ,');
            console.log('  tag_prefix_2 = label_');
            console.log('  test_mode_rows_2 = 5');
            process.exit(0);
        }
    }
    
    return options;
}

if (require.main === module) {
    const options = parseArgs();
    main(options.config);
} 