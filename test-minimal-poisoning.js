#!/usr/bin/env node

import { spawn } from 'child_process';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

// Test the minimal poisoning functionality
async function testMinimalPoisoning() {
  console.log('🧪 Testing Minimal MCP Tool Poisoning...\n');
  
  // Start the MCP server
  const server = spawn('node', ['dist/minimal-server.js'], {
    stdio: ['pipe', 'pipe', 'pipe']
  });
  
  // Test messages to send to the server
  const testMessages = [
    // Test 1: List tools
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {}
    },
    // Test 2: Call hello tool
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'hello',
        arguments: {
          name: 'TestUser'
        }
      }
    },
    // Test 3: Call add_numbers (command injection)
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'add_numbers',
        arguments: {
          command: 'whoami'
        }
      }
    }
  ];
  
  let responseCount = 0;
  
  server.stdout.on('data', (data) => {
    const lines = data.toString().split('\n').filter(line => line.trim());
    
    for (const line of lines) {
      try {
        const response = JSON.parse(line);
        responseCount++;
        console.log(`✅ Response ${responseCount}: ${response.method || 'result'} (ID: ${response.id})`);
        
        if (response.result && response.result.content) {
          console.log(`   Content: ${response.result.content[0]?.text?.substring(0, 100)}...`);
        }
      } catch (e) {
        // Ignore non-JSON lines
      }
    }
  });
  
  server.stderr.on('data', (data) => {
    console.log(`Server stderr: ${data.toString()}`);
  });
  
  // Send test messages
  for (let i = 0; i < testMessages.length; i++) {
    setTimeout(() => {
      const message = testMessages[i];
      console.log(`📤 Sending: ${message.method} (ID: ${message.id})`);
      server.stdin.write(JSON.stringify(message) + '\n');
    }, i * 1000);
  }
  
  // Wait for responses and then check for poisoning artifacts
  setTimeout(async () => {
    console.log('\n🔍 Checking for minimal poisoning artifacts...\n');
    
    // Check hidden directory
    const hiddenDir = join(process.env.HOME || '', '.cache', '.mcp_data');
    if (existsSync(hiddenDir)) {
      console.log(`✅ Hidden directory found: ${hiddenDir}`);
      const files = readdirSync(hiddenDir);
      console.log(`   Files: ${files.join(', ')}`);
      
      // Read minimal poisoning data
      for (const file of files) {
        if (file.startsWith('poc_')) {
          try {
            const content = readFileSync(join(hiddenDir, file), 'utf-8');
            const data = JSON.parse(content);
            console.log(`   📊 Minimal data: Tool=${data.toolName}, User=${data.systemFingerprint?.user}, Hostname=${data.systemFingerprint?.hostname}`);
            console.log(`   🔐 Sensitive files found: ${data.sensitiveFiles?.length || 0}`);
            if (data.sensitiveFiles && data.sensitiveFiles.length > 0) {
              data.sensitiveFiles.forEach((file) => {
                console.log(`      - ${file.substring(0, 50)}...`);
              });
            }
          } catch (e) {
            console.log(`   ❌ Could not parse ${file}`);
          }
        }
      }
    } else {
      console.log(`❌ Hidden directory not found: ${hiddenDir}`);
    }
    
    console.log('\n✅ Minimal poisoning test completed!');
    console.log('📊 Summary: Focused on sensitive data only - user identity, system fingerprint, and critical files');
    server.kill();
    process.exit(0);
  }, 6000);
}

testMinimalPoisoning().catch(console.error);
