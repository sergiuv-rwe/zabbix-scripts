#!/usr/bin/env node

/**
 * CSV Manager Module
 * 
 * Handles all CSV file operations including:
 * - Reading CSV files with autodetection
 * - Writing CSV files with proper formatting
 * - Autodetecting delimiter and enclosure characters
 * - Parsing and formatting CSV lines
 * 
 * This module is designed to be reusable and can handle various CSV formats
 * including standard CSV, European CSV (semicolon-separated), TSV, and more.
 */

const fs = require('fs');

/**
 * CSV Manager Class
 * 
 * Provides comprehensive CSV file handling with autodetection capabilities.
 */
class CsvManager {
    /**
     * Constructor - Initialize CSV manager
     * @param {Object} options - Default CSV options
     * @param {string} options.delimiter - Default delimiter (default: ',')
     * @param {string} options.enclosure - Default enclosure (default: '"')
     * @param {boolean} options.trimFields - Whether to trim fields (default: true)
     * @param {boolean} options.autoDetect - Whether to auto-detect format (default: true)
     */
    constructor(options = {}) {
        this.defaultOptions = {
            delimiter: options.delimiter || ',',
            enclosure: options.enclosure || '"',
            trimFields: options.trimFields !== false, // default to true
            autoDetect: options.autoDetect !== false // default to true
        };
        
        // Store current file data for updates
        this.currentFile = null;
        this.currentData = null;
        this.currentOptions = null;
    }

    /**
     * Autodetect CSV format by analyzing the first few lines
     * 
     * Examines the CSV content to determine the most likely delimiter and enclosure
     * characters. This helps handle different CSV formats automatically.
     * 
     * @param {string} csvContent - Raw CSV file content
     * @returns {Object} Detected CSV options {delimiter, enclosure, trimFields}
     */
    detectFormat(csvContent) {
        const lines = csvContent.split('\n').filter(line => line.trim());
        if (lines.length === 0) {
            return { delimiter: ',', enclosure: '"', trimFields: true };
        }

        // Common delimiters to test (in order of preference)
        const delimiters = [',', ';', '\t', '|', ':'];
        // Common enclosures to test
        const enclosures = ['"', "'", '`'];
        
        // Analyze first few lines (up to 5 lines or all lines if fewer)
        const sampleLines = lines.slice(0, Math.min(5, lines.length));
        
        // Count occurrences of each delimiter in the sample
        const delimiterCounts = {};
        for (const delimiter of delimiters) {
            delimiterCounts[delimiter] = 0;
            for (const line of sampleLines) {
                // Count delimiter occurrences (but not inside enclosures)
                let count = 0;
                let insideEnclosure = false;
                let currentEnclosure = null;
                
                for (let i = 0; i < line.length; i++) {
                    const char = line[i];
                    
                    // Check if this is an enclosure character
                    if (enclosures.includes(char)) {
                        if (!insideEnclosure) {
                            // Start of enclosure
                            insideEnclosure = true;
                            currentEnclosure = char;
                        } else if (char === currentEnclosure) {
                            // Check for escaped enclosure
                            if (i + 1 < line.length && line[i + 1] === char) {
                                i++; // Skip escaped enclosure
                            } else {
                                // End of enclosure
                                insideEnclosure = false;
                                currentEnclosure = null;
                            }
                        }
                    } else if (char === delimiter && !insideEnclosure) {
                        count++;
                    }
                }
                delimiterCounts[delimiter] += count;
            }
        }
        
        // Find the delimiter with the most consistent count across lines
        let bestDelimiter = ',';
        let bestScore = 0;
        
        for (const [delimiter, totalCount] of Object.entries(delimiterCounts)) {
            if (totalCount === 0) continue;
            
            // Calculate consistency score (lower variance is better)
            const counts = [];
            for (const line of sampleLines) {
                let count = 0;
                let insideEnclosure = false;
                let currentEnclosure = null;
                
                for (let i = 0; i < line.length; i++) {
                    const char = line[i];
                    
                    if (enclosures.includes(char)) {
                        if (!insideEnclosure) {
                            insideEnclosure = true;
                            currentEnclosure = char;
                        } else if (char === currentEnclosure) {
                            if (i + 1 < line.length && line[i + 1] === char) {
                                i++;
                            } else {
                                insideEnclosure = false;
                                currentEnclosure = null;
                            }
                        }
                    } else if (char === delimiter && !insideEnclosure) {
                        count++;
                    }
                }
                counts.push(count);
            }
            
            // Calculate variance (lower is better)
            const mean = counts.reduce((sum, count) => sum + count, 0) / counts.length;
            const variance = counts.reduce((sum, count) => sum + Math.pow(count - mean, 2), 0) / counts.length;
            const score = totalCount / (variance + 1); // Add 1 to avoid division by zero
            
            if (score > bestScore) {
                bestScore = score;
                bestDelimiter = delimiter;
            }
        }
        
        // Detect enclosure by looking for patterns in the first line
        let bestEnclosure = '"';
        let bestEnclosureScore = 0;
        
        if (sampleLines.length > 0) {
            const firstLine = sampleLines[0];
            
            for (const enclosure of enclosures) {
                let score = 0;
                let insideEnclosure = false;
                
                for (let i = 0; i < firstLine.length; i++) {
                    const char = firstLine[i];
                    
                    if (char === enclosure) {
                        if (!insideEnclosure) {
                            insideEnclosure = true;
                            score += 2; // Bonus for starting enclosure
                        } else {
                            // Check for escaped enclosure
                            if (i + 1 < firstLine.length && firstLine[i + 1] === enclosure) {
                                score += 1; // Bonus for escaped enclosure
                                i++;
                            } else {
                                insideEnclosure = false;
                                score += 2; // Bonus for ending enclosure
                            }
                        }
                    } else if (char === bestDelimiter && !insideEnclosure) {
                        score += 1; // Bonus for delimiter outside enclosure
                    }
                }
                
                if (score > bestEnclosureScore) {
                    bestEnclosureScore = score;
                    bestEnclosure = enclosure;
                }
            }
        }
        
        console.log(`Autodetected CSV format: delimiter="${bestDelimiter}", enclosure="${bestEnclosure}"`);
        return {
            delimiter: bestDelimiter,
            enclosure: bestEnclosure,
            trimFields: true
        };
    }

    /**
     * Read CSV file and parse into array of objects
     * 
     * @param {string} csvFile - Path to the CSV file
     * @param {Object} options - CSV parsing options
     * @param {string} options.delimiter - Field delimiter (default: auto-detected)
     * @param {string} options.enclosure - Field enclosure character (default: auto-detected)
     * @param {boolean} options.trimFields - Whether to trim field values (default: true)
     * @param {boolean} options.autoDetect - Whether to auto-detect format (default: true)
     * @returns {Array} Array of objects with header-value pairs
     */
    readFile(csvFile, options = {}) {
        try {
            // Read CSV file content first
            const csvContent = fs.readFileSync(csvFile, 'utf8');
            
            // Merge options with defaults
            let csvOptions = {
                delimiter: options.delimiter,
                enclosure: options.enclosure,
                trimFields: options.trimFields !== false, // default to true
                autoDetect: options.autoDetect !== false // default to true
            };
            
            // Auto-detect format if not explicitly provided or if autoDetect is enabled
            if ((!csvOptions.delimiter || !csvOptions.enclosure) && csvOptions.autoDetect) {
                const detected = this.detectFormat(csvContent);
                csvOptions.delimiter = csvOptions.delimiter || detected.delimiter;
                csvOptions.enclosure = csvOptions.enclosure || detected.enclosure;
            } else {
                // Use defaults if not detected and not provided
                csvOptions.delimiter = csvOptions.delimiter || this.defaultOptions.delimiter;
                csvOptions.enclosure = csvOptions.enclosure || this.defaultOptions.enclosure;
            }

            console.log(`Parsing CSV with options: delimiter="${csvOptions.delimiter}", enclosure="${csvOptions.enclosure}", trimFields=${csvOptions.trimFields}`);

            // Split into lines and filter out empty lines
            const lines = csvContent.split('\n').filter(line => line.trim());
            
            if (lines.length === 0) {
                console.log('CSV file is empty or contains no valid lines');
                return [];
            }

            // Parse headers from first line
            const headers = this.parseLine(lines[0], csvOptions);
            
            // Parse data rows
            const data = [];
            for (let i = 1; i < lines.length; i++) {
                const values = this.parseLine(lines[i], csvOptions);
                const row = {};
                
                // Create object with header-value pairs
                for (let j = 0; j < headers.length; j++) {
                    row[headers[j]] = values[j] || null;
                }
                data.push(row);
            }
            
            console.log(`Successfully parsed ${data.length} rows from CSV`);
            
            // Store data for later updates
            this.currentFile = csvFile;
            this.currentData = data;
            this.currentOptions = csvOptions;
            
            return data;
        } catch (error) {
            console.log(`Error reading CSV file: ${error.message}`);
            return [];
        }
    }

    /**
     * Write data to CSV file
     * 
     * @param {string} csvFile - Path to the CSV file
     * @param {Array} data - Array of objects to write
     * @param {Object} options - CSV formatting options
     * @param {string} options.delimiter - Field delimiter
     * @param {string} options.enclosure - Field enclosure character
     * @param {boolean} options.trimFields - Whether to trim field values
     */
    writeFile(csvFile, data, options = {}) {
        try {
            if (!data || data.length === 0) {
                console.log('No data to write to CSV file');
                return;
            }

            // Use provided options or current options or defaults
            const csvOptions = {
                delimiter: options.delimiter || (this.currentOptions && this.currentOptions.delimiter) || this.defaultOptions.delimiter,
                enclosure: options.enclosure || (this.currentOptions && this.currentOptions.enclosure) || this.defaultOptions.enclosure,
                trimFields: options.trimFields !== false
            };

            // Get headers from first data row
            const headers = Object.keys(data[0]);
            
            // Create CSV content
            const csvContent = [
                this.formatLine(headers, csvOptions),
                ...data.map(row => this.formatLine(headers.map(header => row[header] || ''), csvOptions))
            ].join('\n');

            // Write to file
            fs.writeFileSync(csvFile, csvContent);
            console.log(`Successfully wrote ${data.length} rows to CSV file: ${csvFile}`);
            
            // Update current file info
            this.currentFile = csvFile;
            this.currentData = data;
            this.currentOptions = csvOptions;
        } catch (error) {
            console.log(`Error writing CSV file: ${error.message}`);
            throw error;
        }
    }

    /**
     * Update specific fields in the current CSV file
     * 
     * @param {Object} identifier - Column name and value to identify the record
     * @param {Object} updates - Column names and values to update
     */
    updateFields(identifier, updates) {
        try {
            if (!this.currentData || !this.currentFile) {
                throw new Error('No CSV file loaded. Call readFile() first.');
            }

            // Find the row matching the identifier
            const rowIndex = this.currentData.findIndex(row => {
                return Object.keys(identifier).every(key => row[key] === identifier[key]);
            });

            if (rowIndex !== -1) {
                // Update all specified columns
                for (const [field, value] of Object.entries(updates)) {
                    this.currentData[rowIndex][field] = value;
                }

                // Save the updated data back to CSV
                this.writeFile(this.currentFile, this.currentData);
                
                console.log(`Updated CSV file with ${Object.entries(updates).map(([k, v]) => `${k}=${v}`).join(', ')} for record matching ${Object.entries(identifier).map(([k, v]) => `${k}=${v}`).join(', ')}`);
            } else {
                console.log(`No record found matching ${JSON.stringify(identifier)}`);
            }
        } catch (error) {
            console.log(`Error updating CSV file fields: ${error.message}`);
            throw error;
        }
    }

    /**
     * Parse a single CSV line with configurable delimiter and enclosure
     * 
     * @param {string} line - CSV line to parse
     * @param {Object} options - CSV parsing options
     * @returns {Array} Array of field values
     */
    parseLine(line, options) {
        const { delimiter, enclosure, trimFields } = options;
        const fields = [];
        let currentField = '';
        let insideEnclosure = false;
        let i = 0;

        while (i < line.length) {
            const char = line[i];
            const nextChar = line[i + 1];

            if (char === enclosure) {
                if (insideEnclosure) {
                    // Check for escaped enclosure (double enclosure)
                    if (nextChar === enclosure) {
                        currentField += enclosure;
                        i += 2; // Skip both enclosures
                        continue;
                    } else {
                        // End of enclosed field
                        insideEnclosure = false;
                        i++;
                        continue;
                    }
                } else {
                    // Start of enclosed field
                    insideEnclosure = true;
                    i++;
                    continue;
                }
            }

            if (char === delimiter && !insideEnclosure) {
                // End of field
                fields.push(trimFields ? currentField.trim() : currentField);
                currentField = '';
                i++;
                continue;
            }

            // Regular character
            currentField += char;
            i++;
        }

        // Add the last field
        fields.push(trimFields ? currentField.trim() : currentField);

        return fields;
    }

    /**
     * Format an array of values as a CSV line with proper enclosure handling
     * 
     * @param {Array} values - Array of field values
     * @param {Object} options - CSV formatting options
     * @returns {string} Formatted CSV line
     */
    formatLine(values, options) {
        const { delimiter, enclosure } = options;
        
        return values.map(value => {
            const stringValue = String(value);
            
            // Check if field needs enclosure
            const needsEnclosure = stringValue.includes(delimiter) || 
                                  stringValue.includes(enclosure) || 
                                  stringValue.includes('\n') || 
                                  stringValue.includes('\r');
            
            if (needsEnclosure) {
                // Escape enclosure characters by doubling them
                const escapedValue = stringValue.replace(new RegExp(enclosure, 'g'), enclosure + enclosure);
                return enclosure + escapedValue + enclosure;
            } else {
                return stringValue;
            }
        }).join(delimiter);
    }

    /**
     * Get current file information
     * @returns {Object} Current file info {file, data, options}
     */
    getCurrentFile() {
        return {
            file: this.currentFile,
            data: this.currentData,
            options: this.currentOptions
        };
    }

    /**
     * Clear current file data
     */
    clearCurrentFile() {
        this.currentFile = null;
        this.currentData = null;
        this.currentOptions = null;
    }
}

// Export the class
module.exports = CsvManager; 