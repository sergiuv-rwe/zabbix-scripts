# Tags Sync - Offline Package

This is a self-contained package for running the tags sync script on machines without internet access.

## Requirements
- Node.js 12.x or higher
- No internet connection required

## Installation

1. Copy this entire `offline-package` folder to the target machine
2. Navigate to the folder on the target machine
3. Make sure you have a `config.ini` file in the same directory
4. Run the script

## Usage

```bash
# Navigate to the offline-package directory
cd offline-package

# Run the script
node main.js --config config.ini
```

## Files included
- `main.js` - The main script
- `package.json` - Package configuration
- `node_modules/` - All dependencies (no internet required)
- `setup.sh` - Setup script (not needed for offline use)
- `README.md` - This file

## Troubleshooting

If you encounter any issues:

1. Make sure Node.js 12+ is installed
2. Verify the `config.ini` file exists and is properly configured
3. Check that all files in `node_modules/` are present

## Example config.ini
```ini
[DEFAULT]
api_endpoint = http://your-api-endpoint
auth_token = your-auth-token
csv_file_path = /path/to/your/data.csv
csv_separator = ;
tag_prefix = tag_
test_mode_rows = 0
log_file = sync.log
``` 