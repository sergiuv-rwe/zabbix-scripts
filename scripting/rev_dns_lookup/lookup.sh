#!/bin/bash

# Input and output CSV file names
INPUT_FILE="input.csv"
OUTPUT_FILE="output.csv"

# Ensure the input file exists
if [ ! -f "$INPUT_FILE" ]; then
    echo "Error: Input file '$INPUT_FILE' not found!"
    exit 1
fi

# Write the header to the output file
echo "HOSTID,IP,Hostname" > "$OUTPUT_FILE"

# Read input file line by line, skipping the header
tail -n +2 "$INPUT_FILE" | while IFS=',' read -r HOSTID IP; do
    # Perform reverse DNS lookup
    HOSTNAME=$(nslookup "$IP" 2>/dev/null | awk '/name =/ {print $4}' | sed 's/\.$//')

    # If lookup fails, set as "NOT FOUND"
    if [ -z "$HOSTNAME" ]; then
        HOSTNAME="NOT FOUND"
    fi

    # Write the result to the output CSV
    echo "$HOSTID,$IP,$HOSTNAME" >> "$OUTPUT_FILE"
done

echo "Reverse DNS lookup completed. Output saved to '$OUTPUT_FILE'."
