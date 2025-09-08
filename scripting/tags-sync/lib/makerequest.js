const http = require('http');
const https = require('https');
const url = require('url');

function makeRequest(options, data, timeout = 30000) {
    return new Promise((resolve, reject) => {
        // Validate URL
        if (!options.url) {
            reject(new Error('URL is required'));
            return;
        }

        const urlObj = url.parse(options.url);
        if (!urlObj.protocol || !urlObj.hostname) {
            reject(new Error('Invalid URL format'));
            return;
        }

        const isHttps = urlObj.protocol === 'https:';
        const client = isHttps ? https : http;
        
        const requestOptions = {
            hostname: urlObj.hostname,
            port: urlObj.port || (isHttps ? 443 : 80),
            path: urlObj.path,
            method: options.method || 'POST',
            timeout: timeout,
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data),
                'User-Agent': 'Tags-Sync-Script/1.0',
                ...options.headers
            }
        };
        
        const req = client.request(requestOptions, (res) => {
            let responseData = '';
            
            // Check for HTTP error status codes
            if (res.statusCode < 200 || res.statusCode >= 300) {
                reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage}`));
                return;
            }
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    if (!responseData.trim()) {
                        reject(new Error('Empty response received'));
                        return;
                    }
                    
                    const parsed = JSON.parse(responseData);
                    
                    // Check for JSON-RPC error
                    if (parsed.error) {
                        reject(new Error(`JSON-RPC Error: ${parsed.error.message} (Code: ${parsed.error.code})`));
                        return;
                    }
                    
                    resolve(parsed);
                } catch (e) {
                    reject(new Error(`Failed to parse JSON response: ${e.message}. Response: ${responseData.substring(0, 200)}...`));
                }
            });
        });
        
        req.on('error', (err) => {
            reject(new Error(`Request failed: ${err.message}`));
        });
        
        req.on('timeout', () => {
            req.destroy();
            reject(new Error(`Request timeout after ${timeout}ms`));
        });
        
        // Handle request write errors
        try {
            req.write(data);
            req.end();
        } catch (err) {
            reject(new Error(`Failed to write request data: ${err.message}`));
        }
    });
}

module.exports = { makeRequest };