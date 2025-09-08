# Zabbix Dashboard Manager

A Node.js script for managing Zabbix dashboards via the Zabbix API. This tool allows you to create, update, and manage dashboards and scripts based on CSV data.

## Features

- **Zabbix API Integration**: Connect to Zabbix using API token authentication
- **Dashboard Management**: Create and update dashboards from templates
- **Script Management**: Create URL scripts for dashboard access
- **CSV Processing**: Read and update CSV files with autodetection
- **Template Caching**: Efficient template retrieval with caching
- **Error Handling**: Comprehensive error handling and logging
- **No External Dependencies**: Uses only Node.js built-in modules

## Project Structure

```
dashboard-update/
├── main.js                 # Main dashboard management script
├── csv-manager.js          # CSV processing module (NEW!)
├── test-autodetect.js      # CSV autodetection test script
├── csv-example.js          # CSV manager usage examples
├── config.ini.example      # Configuration file template
├── groups.csv.example      # CSV data file template
├── debug-api.js            # API connectivity test script
├── run.bat                 # Windows batch script
├── run.ps1                 # Windows PowerShell script
└── README.md               # This file
```

## CSV Manager Module

The project now includes a separate `csv-manager.js` module that handles all CSV operations:

### Features
- **Autodetection**: Automatically detects delimiter and enclosure characters
- **Multiple Formats**: Supports comma, semicolon, tab, pipe, and colon delimiters
- **Flexible Enclosures**: Handles double quotes, single quotes, and backticks
- **Read/Write Operations**: Complete CSV file reading and writing
- **Field Updates**: Update specific fields in CSV files
- **Reusable**: Can be used independently in other projects

### Usage Examples

```javascript
const CsvManager = require('./csv-manager.js');

// Create CSV manager
const csvManager = new CsvManager();

// Read CSV with autodetection
const data = csvManager.readFile('./groups.csv');

// Read CSV with explicit format
const data = csvManager.readFile('./groups.csv', {
    delimiter: ';',
    enclosure: '"',
    autoDetect: false
});

// Write CSV data
csvManager.writeFile('./output.csv', data);

// Update specific fields
csvManager.updateFields(
    { group_name: 'Sites/DE/Berlin' },
    { lastUpdate: new Date().toISOString() }
);
```

## Installation

1. **Clone or download** the project files
2. **Copy the configuration template**:
   ```bash
   cp config.ini.example config.ini
   ```
3. **Edit the configuration** file with your Zabbix server details
4. **Prepare your CSV file** with group data (see CSV Format section)

## Configuration

Edit `config.ini` with your settings:

```ini
[zabbix]
url = https://your-zabbix-server.com/api_jsonrpc.php
token = your-api-token-here

[dashboard]
csv_file = groups.csv
search_pattern = Sites/DE/*

[csv]
# CSV parsing options (autodetection enabled by default)
# delimiter = ,
# enclosure = "
# trim_fields = true
# auto_detect = true
```

## CSV Format

Your CSV file should have these columns:

| Column | Required | Description |
|--------|----------|-------------|
| `group_name` | Yes | Host group name in Zabbix |
| `dashboardTemplateId` | Yes | ID of the template dashboard to use |
| `tag_PARKID` | Yes | Park identifier |
| `tag_SITE_ID` | Yes | Site identifier |
| `tag_SITE_NAME` | Yes | Human-readable site name |
| `groupid` | No | Host group ID (filled by script) |
| `dashboardID` | No | Dashboard ID (filled by script) |
| `scriptID` | No | Script ID (filled by script) |
| `mapID` | No | Map ID (filled by script) |
| `lastUpdate` | No | Last update timestamp (filled by script) |
| `lastError` | No | Last error message (filled by script) |

### Example CSV

```csv
group_name,dashboardTemplateId,tag_PARKID,tag_SITE_ID,tag_SITE_NAME
"Sites/DE/Berlin",123,PARK001,SITE001,"Berlin Data Center"
"Sites/DE/Munich",123,PARK002,SITE002,"Munich Data Center"
"Sites/FR/Paris",456,PARK003,SITE003,"Paris Data Center"
```

## Usage

### Basic Usage

```bash
# Using configuration file
node main.js --config config.ini

# Using command line arguments
node main.js --url "https://zabbix-server.com/api_jsonrpc.php" --token "your-token" --csv-file "groups.csv"
```

### Windows Usage

```bash
# Using batch script
run.bat

# Using PowerShell script
powershell -ExecutionPolicy Bypass -File run.ps1
```

### Testing CSV Autodetection

```bash
# Test CSV autodetection with different formats
node test-autodetect.js

# Run CSV manager examples
node csv-example.js
```

### Debug API Connectivity

```bash
# Test Zabbix API connection
node debug-api.js --url "https://zabbix-server.com/api_jsonrpc.php" --token "your-token"
```

## Command Line Options

| Option | Description | Required |
|--------|-------------|----------|
| `--config` | Path to configuration file | No |
| `--url` | Zabbix server URL | Yes* |
| `--token` | Zabbix API token | Yes* |
| `--csv-file` | Path to CSV file | Yes* |
| `--search-col` | Column to search in | No |
| `--search-pattern` | Pattern to search for | No |

*Required if not specified in config file

## CSV Autodetection

The script automatically detects CSV format by analyzing the file content:

### Supported Formats
- **Standard CSV**: Comma-separated with double quotes
- **European CSV**: Semicolon-separated with double quotes
- **TSV**: Tab-separated values
- **Pipe-separated**: Pipe-delimited values
- **Custom delimiters**: Colon, etc.

### Autodetection Algorithm
1. Analyzes the first 5 lines of the CSV file
2. Tests common delimiters: `,`, `;`, `\t`, `|`, `:`
3. Tests common enclosures: `"`, `'`, `` ` ``
4. Selects the format that produces the most consistent field counts
5. Falls back to comma + double quotes if detection fails

### Override Autodetection
You can override autodetection in the config file:

```ini
[csv]
delimiter = ;
enclosure = "
auto_detect = false
```

## Error Handling

The script provides comprehensive error handling:

- **API Errors**: Network issues, authentication problems
- **CSV Errors**: File not found, parsing issues
- **Data Errors**: Missing required fields, invalid data
- **Zabbix Errors**: Template not found, group not found

All errors are logged to the console and stored in the CSV file's `lastError` column.

## API Token Setup

1. **Log into Zabbix** as an administrator
2. **Go to Administration** → **General** → **API tokens**
3. **Create a new token** with these permissions:
   - Read access to Host groups
   - Read access to Dashboards
   - Read/Write access to Scripts
4. **Copy the token** to your configuration file

## Troubleshooting

### Common Issues

1. **"Invalid params" error**: Check your API token permissions
2. **"Connection refused"**: Verify the Zabbix server URL
3. **"CSV file not found"**: Check the file path in your config
4. **"Template not found"**: Verify the dashboard template ID exists

### Debug Steps

1. **Test API connectivity**:
   ```bash
   node debug-api.js --url "your-url" --token "your-token"
   ```

2. **Test CSV parsing**:
   ```bash
   node test-autodetect.js
   ```

3. **Check configuration**:
   ```bash
   node main.js --config config.ini --help
   ```

## Development

### Adding New Features

The modular design makes it easy to extend:

- **CSV Operations**: Use the `CsvManager` class
- **API Operations**: Extend the `ZabbixAPI` class
- **Dashboard Logic**: Modify the `ZabbixDashboardManager` class

### Testing

```bash
# Test CSV functionality
node test-autodetect.js

# Test API connectivity
node debug-api.js

# Test main functionality
node main.js --config config.ini
```

## License

This project is provided as-is for internal use.

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review the error messages in the console
3. Verify your configuration and CSV format 