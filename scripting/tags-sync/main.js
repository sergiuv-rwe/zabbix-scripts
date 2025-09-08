const fs = require('fs');

const { parseCSV } = require('./lib/parsecsv');
const { parseINI } = require('./lib/parseini');
const { makeRequest } = require('./lib/makerequest');
const { Logger } = require('./lib/logger');


const helpText = `Usage: node main.js [options]
Options:
    --config, -c <file>  Path to configuration file (REQUIRED)
    --help, -h           Show this help message

Configuration file format:
    [DEFAULT]
    api_endpoint = http://your-zabbix-server/api_jsonrpc.php
    auth_token = your-auth-token
    log_file = sync.log

    # Input CSV with group information
    input_csv_path = /path/to/groups.csv
    input_csv_separator = ;
    group_filter = production*,staging*  # Optional: filter groups by name
    host_filter = web*,db*,app*  # Optional: filter hosts by name (supports wildcards)
    test_mode_rows = 0

    # Tag mapping CSV files
    tag_mapping_csv_1 = /path/to/infrastructure-tags.csv
    tag_mapping_separator_1 = ;

    tag_mapping_csv_2 = /path/to/business-tags.csv
    tag_mapping_separator_2 = ,

Input CSV format (must have groupid and groupname columns):
    groupid,groupname
    1,Production Servers
    2,Development Servers

Tag mapping CSV format (groupid + tag columns):
    groupid,tag_ENVIRONMENT,tag_DEPARTMENT,tag_LOCATION
    1,production,IT,datacenter-1
    2,development,Engineering,office-2`;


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

    async getHostsByGroupId(groupId) {
        try {
            const payload = {
                jsonrpc: '2.0',
                method: 'host.get',
                params: {
                    groupids: groupId,
                    output: ['name', 'host', 'hostid'],
                    selectGroups: ['groupid', 'name']
                },
                id: 1
            };
            
            const response = await makeRequest({
                url: this.apiEndpoint,
                headers: this.headers
            }, JSON.stringify(payload));
            
            return response.result || [];
        } catch (e) {
            logger.error(`Error getting hosts for group ID ${groupId}: ${e}`);
            throw e;
        }
    }

    async updateHostTags(hostId, updatedTags) {
        try {
            const payload = {
                jsonrpc: '2.0',
                method: 'host.update',
                params: {
                    hostid: hostId,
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
            logger.error(`Error updating host ${hostId}: ${e}`);
            throw e;
        }
    }

    async getHostCurrentTags(hostId) {
        try {
            const payload = {
                jsonrpc: '2.0',
                method: 'host.get',
                params: {
                    hostids: hostId,
                    output: ['hostid'],
                    selectTags: ['tag', 'value']
                },
                id: 1
            };
            
            const response = await makeRequest({
                url: this.apiEndpoint,
                headers: this.headers
            }, JSON.stringify(payload));
            
            const hosts = response.result || [];
            return hosts.length > 0 ? hosts[0].tags || [] : [];
        } catch (e) {
            logger.error(`Error getting current tags for host ${hostId}: ${e}`);
            throw e;
        }
    }
}

// Global logger instance
let logger = new Logger();

// Load tag mappings from multiple CSV files
function loadTagMappings(config) {
    const tagMappings = new Map(); // groupId -> array of tag objects
    
    // Load each tag mapping CSV
    let mappingIndex = 1;
    while (config[`tag_mapping_csv_${mappingIndex}`]) {
        const csvPath = config[`tag_mapping_csv_${mappingIndex}`];
        const separator = config[`tag_mapping_separator_${mappingIndex}`] || ';';
        
        logger.info(`Loading tag mappings from: ${csvPath}`);
        
        try {
            const csvContent = fs.readFileSync(csvPath, 'utf-8');
            const rows = parseCSV(csvContent, separator);
            
            for (const row of rows) {
                const groupId = row.groupid;
                if (!groupId) continue;
                
                if (!tagMappings.has(groupId)) {
                    tagMappings.set(groupId, []);
                }

                
                // Extract only columns that start with 'tag_' as tags
                const tags = [];
                for (const [key, value] of Object.entries(row)) {
                    if (key.startsWith('tag_') && value && value.trim() !== '') {
                        const tagName = key.slice(4).toUpperCase(); // Remove 'tag_' prefix
                        const trimmedValue = String(value).trim();
                        
                        // Only add tag if value is not empty after trimming
                        if (trimmedValue !== '') {
                            tags.push({
                                tag: tagName,
                                value: trimmedValue
                            });
                        }
                    }
                }
                
                tagMappings.get(groupId).push(...tags);
            }
            
            logger.info(`Loaded ${rows.length} tag mappings from ${csvPath}`);
        } catch (e) {
            logger.error(`Error loading tag mappings from ${csvPath}: ${e}`);
        }
        
        mappingIndex++;
    }
    console.log(tagMappings);
    return tagMappings;
}

// Check if group name matches filter
function matchesGroupFilter(groupName, groupFilter) {
    if (!groupFilter) return true;
    
    // Support multiple filters separated by comma
    const filters = groupFilter.split(',').map(f => f.trim());
    
    return filters.some(filter => {
        // Support wildcard matching
        if (filter.includes('*')) {
            const regex = new RegExp(filter.replace(/\*/g, '.*'), 'i');
            return regex.test(groupName);
        }
        return groupName.toLowerCase() === filter.toLowerCase();
    });
}

// Check if host matches filter criteria
function matchesHostFilter(host, hostFilter) {
    if (!hostFilter) return true;
    
    // Support multiple filters separated by comma
    const filters = hostFilter.split(',').map(f => f.trim());
    
    return filters.some(filter => {
        // Support wildcard matching for host name
        if (filter.includes('*')) {
            const regex = new RegExp(filter.replace(/\*/g, '.*'), 'i');
            return regex.test(host.host) || regex.test(host.name);
        }
        
        // Exact match (case insensitive) for host name or display name
        const filterLower = filter.toLowerCase();
        return host.host.toLowerCase() === filterLower || 
            host.name.toLowerCase() === filterLower;
    });
}

// Merge tags, keeping the latest value for duplicate tags
function mergeTags(existingTags, newTags) {
    const tagMap = new Map();
    
    // Add existing tags
    for (const tag of existingTags) {
        tagMap.set(tag.tag, tag.value);
    }
    
    // Add/update with new tags
    for (const tag of newTags) {
        tagMap.set(tag.tag, tag.value);
    }
    
    // Convert back to array
    return Array.from(tagMap.entries()).map(([tag, value]) => ({ tag, value }));
}

async function main(configPath) {
    // Validate config path
    if (!configPath) {
        console.error('Error: Configuration file path is required');
        console.error('Usage: node main.js --config <config-file>');
        console.error('       node main.js -c <config-file>');
        process.exit(1);
    }

    // Read config
    let config;
    try {
        const configContent = fs.readFileSync(configPath, 'utf-8');
        const parsedConfig = parseINI(configContent);
        config = parsedConfig.DEFAULT || {};
    } catch (e) {
        console.error(`Error reading configuration file '${configPath}': ${e.message}`);
        process.exit(1);
    }

    // Reconfigure logger if log_file is set
    if (config.log_file) {
        logger = new Logger(config.log_file);
    }

    const API_ENDPOINT = config.api_endpoint;
    const AUTH_TOKEN = config.auth_token;
    const INPUT_CSV_PATH = config.input_csv_path;
    const INPUT_CSV_SEPARATOR = config.input_csv_separator || ';';
    const GROUP_FILTER = config.group_filter;
    const HOST_FILTER = config.host_filter;
    const TEST_MODE_ROWS = parseInt(config.test_mode_rows || '0', 10);

    logger.info('Starting enhanced tag synchronization script');
    logger.info(`API Endpoint: ${API_ENDPOINT}`);
    logger.info(`Input CSV: ${INPUT_CSV_PATH}`);
    if (GROUP_FILTER) {
        logger.info(`Group Filter: ${GROUP_FILTER}`);
    }
    if (HOST_FILTER) {
        logger.info(`Host Filter: ${HOST_FILTER}`);
    }

    const processor = new DataProcessor(API_ENDPOINT, AUTH_TOKEN);

    // Load tag mappings
    logger.info('Loading tag mappings...');
    const tagMappings = loadTagMappings(config);
    logger.info(`Loaded tag mappings for ${tagMappings.size} group IDs`);

    // Load input CSV with group information
    logger.info(`Loading input CSV from: ${INPUT_CSV_PATH}`);
    let inputRows = [];
    try {
        const csvContent = fs.readFileSync(INPUT_CSV_PATH, 'utf-8');
        inputRows = parseCSV(csvContent, INPUT_CSV_SEPARATOR);
        
        if (TEST_MODE_ROWS > 0) {
            inputRows = inputRows.slice(0, TEST_MODE_ROWS);
        }
        
        logger.info(`Loaded ${inputRows.length} rows from input CSV`);
    } catch (e) {
        logger.error(`Error reading input CSV: ${e}`);
        return;
    }

    // Process each group
    let processedGroups = 0;
    let updatedHosts = 0;
    
    for (let [index, row] of inputRows.entries()) {
        const groupId = row.groupid;
        const groupName = row.groupname;
        
        
        if (!groupId) {
            logger.warn(`Row ${index + 1}: Missing groupid for ${groupName}, skipping`);
            continue;
        }
        
        // Check group filter
        if (!matchesGroupFilter(groupName, GROUP_FILTER)) {
            logger.info(`Skipping group "${groupName}" (doesn't match filter)`);
            continue;
        }
        
        logger.info(`Processing group ${index + 1}/${inputRows.length}: ${groupName} (ID: ${groupId})`);
        
        try {
            // Get hosts in this group
            const hosts = await processor.getHostsByGroupId(groupId);
            logger.info(`Found ${hosts.length} hosts in group "${groupName}"`);
            
            if (hosts.length === 0) {
                logger.warn(`No hosts found in group "${groupName}"`);
                continue;
            }
            
            // Process each host
            for (const host of hosts) {
                logger.info(`Processing host: ${host.host} (${host.name})`);
                
                // Check host filter
                if (!matchesHostFilter(host, HOST_FILTER)) {
                    logger.info(`Skipping host ${host.host} (doesn't match host filter)`);
                    continue;
                }
                
                try {
                    // Get current tags
                    const currentTags = await processor.getHostCurrentTags(host.hostid);
                    

                    logger.info(`Current tags for ${host.host}: ${JSON.stringify(currentTags)}`);
                    
                    // Collect all applicable tags for this host
                    const applicableTags = [];
                    if(!currentTags.filter(tag => tag.tag == 'ACCESS_DEVICE').length) {
                        applicableTags.push({tag:"ACCESS_DEVICE",value:"FALSE"});
                    }
                    // Check each group the host belongs to
                    for (const hostGroup of host.groups || []) {
                        const groupTags = tagMappings.get(hostGroup.groupid);
                        if (groupTags && groupTags.length > 0) {
                            logger.info(`Adding ${groupTags.length} tags from group "${hostGroup.name}"`);
                            applicableTags.push(...groupTags);
                        }
                    }
                    
                    if (applicableTags.length === 0) {
                        logger.info(`No applicable tags found for host ${host.host}`);
                        continue;
                    }
                    
                    // Merge tags
                    const mergedTags = mergeTags(currentTags, applicableTags);
                    
                    // Filter out empty tags (tags with empty or whitespace-only values)
                    const filteredTags = mergedTags.filter(tag => 
                        tag.value && tag.value.trim() !== ''
                    );
                    
                    logger.info(`Merged tags for ${host.host}: ${JSON.stringify(mergedTags)}`);
                    logger.info(`Filtered tags (non-empty only): ${JSON.stringify(filteredTags)}`);
                    
                    // Check if update is needed
                    const needsUpdate = filteredTags.length !== currentTags.length ||
                        filteredTags.some((tag, index) => 
                            !currentTags[index] || 
                            currentTags[index].tag !== tag.tag || 
                            currentTags[index].value !== tag.value
                        );
                    
                    if (needsUpdate) {
                        logger.info(`Updating tags for host ${host.host} with ${filteredTags.length} non-empty tags`);
                        await processor.updateHostTags(host.hostid, filteredTags);
                        updatedHosts++;
                    } else {
                        logger.info(`No tag updates needed for host ${host.host}`);
                    }
                    
                } catch (e) {
                    logger.error(`Error processing host ${host.host}: ${e}`);
                }
            }
            
            processedGroups++;
            
        } catch (e) {
            logger.error(`Error processing group "${groupName}": ${e}`);
        }
    }
    
    logger.info(`Script completed. Processed ${processedGroups} groups, updated ${updatedHosts} hosts.`);
}

// Simple argument parser
function parseArgs(helpText) {
    const args = process.argv.slice(2);
    const options = {};
    
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--config' || args[i] === '-c') {
            if (i + 1 < args.length) {
                options.config = args[i + 1];
                i++;
            } else {
                console.error('Error: --config requires a file path');
                console.error('Usage: node main.js --config <config-file>');
                process.exit(1);
            }
        } else if (args[i] === '--help' || args[i] === '-h') {
            console.log(helpText);
            process.exit(0);
        } else {
            console.error(`Error: Unknown argument '${args[i]}'`);
            console.error('Use --help for usage information');
            process.exit(1);
        }
    }
    
    return options;
}

if (require.main === module) {
    const options = parseArgs(helpText);
    main(options.config);
} 