#!/usr/bin/env node

/**
 * CSV Manager Example Script
 * 
 * This script demonstrates how to use the CsvManager module independently
 * for reading, writing, and updating CSV files with autodetection.
 */

const CsvManager = require('./csv-manager.js');

/**
 * Example 1: Reading CSV with autodetection
 */
function exampleReadWithAutodetection() {
    console.log('\n=== Example 1: Reading CSV with autodetection ===');
    
    const csvManager = new CsvManager();
    
    // This will automatically detect the format
    const data = csvManager.readFile('./groups.csv');
    
    console.log(`Read ${data.length} rows from CSV`);
    if (data.length > 0) {
        console.log('First row:', data[0]);
    }
}

/**
 * Example 2: Reading CSV with explicit format
 */
function exampleReadWithExplicitFormat() {
    console.log('\n=== Example 2: Reading CSV with explicit format ===');
    
    const csvManager = new CsvManager();
    
    // Force specific format (useful for European CSV files)
    const data = csvManager.readFile('./groups.csv', {
        delimiter: ';',
        enclosure: '"',
        autoDetect: false
    });
    
    console.log(`Read ${data.length} rows with explicit format`);
}

/**
 * Example 3: Writing CSV data
 */
function exampleWriteCsv() {
    console.log('\n=== Example 3: Writing CSV data ===');
    
    const csvManager = new CsvManager();
    
    // Sample data
    const data = [
        { name: 'John Doe', email: 'john@example.com', department: 'IT' },
        { name: 'Jane Smith', email: 'jane@example.com', department: 'HR' },
        { name: 'Bob Johnson', email: 'bob@example.com', department: 'Sales' }
    ];
    
    // Write to CSV file
    csvManager.writeFile('./output.csv', data);
    
    console.log('Data written to output.csv');
}

/**
 * Example 4: Updating CSV fields
 */
function exampleUpdateFields() {
    console.log('\n=== Example 4: Updating CSV fields ===');
    
    const csvManager = new CsvManager();
    
    // First read the file
    csvManager.readFile('./groups.csv');
    
    // Update specific fields
    csvManager.updateFields(
        { group_name: 'Sites/DE/Berlin' },  // Identifier
        { 
            lastUpdate: new Date().toISOString(),
            lastError: null
        }  // Updates
    );
    
    console.log('Updated CSV fields');
}

/**
 * Example 5: Creating CSV manager with custom defaults
 */
function exampleCustomDefaults() {
    console.log('\n=== Example 5: Creating CSV manager with custom defaults ===');
    
    // Create CSV manager with European defaults
    const csvManager = new CsvManager({
        delimiter: ';',
        enclosure: '"',
        trimFields: true,
        autoDetect: true
    });
    
    console.log('Created CSV manager with European defaults');
    return csvManager;
}

/**
 * Example 6: Batch processing multiple CSV files
 */
function exampleBatchProcessing() {
    console.log('\n=== Example 6: Batch processing multiple CSV files ===');
    
    const csvManager = new CsvManager();
    const files = ['./file1.csv', './file2.csv', './file3.csv'];
    
    for (const file of files) {
        try {
            console.log(`Processing ${file}...`);
            const data = csvManager.readFile(file);
            console.log(`  - Read ${data.length} rows`);
            
            // Process data here...
            
        } catch (error) {
            console.log(`  - Error processing ${file}: ${error.message}`);
        }
    }
}

/**
 * Main example function
 */
function runExamples() {
    console.log('CSV Manager Examples');
    console.log('===================\n');
    
    try {
        // Note: These examples assume you have a groups.csv file
        // You can create one or modify the examples to use your own files
        
        exampleCustomDefaults();
        exampleWriteCsv();
        
        // These examples require existing CSV files
        // Uncomment them if you have the files:
        // exampleReadWithAutodetection();
        // exampleReadWithExplicitFormat();
        // exampleUpdateFields();
        // exampleBatchProcessing();
        
        console.log('\n=== Examples completed ===');
        console.log('Check the output.csv file for the written data');
        
    } catch (error) {
        console.error('Example failed:', error.message);
    }
}

// Run examples if this file is executed directly
if (require.main === module) {
    runExamples();
}

module.exports = {
    exampleReadWithAutodetection,
    exampleReadWithExplicitFormat,
    exampleWriteCsv,
    exampleUpdateFields,
    exampleCustomDefaults,
    exampleBatchProcessing
}; 