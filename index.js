// Telegram Solana Address Tracker Bot
// Install dependencies: npm install telegram@2.22.2 input

const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const { NewMessage } = require('telegram/events');
const input = require('input');

// Configuration
const API_ID = 39426892; // Get from https://my.telegram.org
const API_HASH = '76ad50e4fe964bbec03005dedb4eaed8'; // Get from https://my.telegram.org
const STRING_SESSION = '1BAAOMTQ5LjE1NC4xNjcuOTEAUIrZ+A8nqTy7RsQX9jNMfXAYHIlmIpI7gv0xzgotO1++NF0TAY4FuxJeIYu5lJD5wefoCcMMV2lTpT5rGaUVZdSLSpKr9zDUKSdts4T35lSoVGrhGgXbI0i/pZScSggdC6djZRSUvrkxLe6TCwtRPIr7Gw1op4jvQyZebnHCWY4Lk7aUkGczlLI49SoyukK4sb3wzweb81v3EdT1iD0K2Uj7a4Wv5HVJ6nT0+h16o7E1yRY6o2XUg/HN6i+b7oSgHtWNUXanhick6KFZaJWJ7ItJvTzxCZO8YLnLCPxN9763c8vCU54CuE17kYYW6WfYBQlzogw57o2plu1DhiKdPzM='; // Leave empty for first run
const TARGET_CHANNEL = '2292326684'; // e.g., '@channelname' or channel ID
const NOTIFICATION_USER_ID = '6511860356'; // User to send notifications to (e.g., 123456789 or '@username')

// Solana address regex pattern (base58, 32-44 characters)
const SOLANA_ADDRESS_REGEX = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g;

// Store tracked addresses
const trackedAddresses = new Map();

class SolanaTracker {
  constructor() {
    this.client = null;
  }

  async initialize() {
    console.log('Initializing Telegram client...');
    
    const stringSession = new StringSession(STRING_SESSION);
    
    this.client = new TelegramClient(stringSession, API_ID, API_HASH, {
      connectionRetries: 5,
    });

    await this.client.start({
      phoneNumber: async () => await input.text('Enter your phone number: '),
      password: async () => await input.text('Enter your password: '),
      phoneCode: async () => await input.text('Enter the code you received: '),
      onError: (err) => console.log(err),
    });

    console.log('Connected successfully!');
    console.log('Your session string (save this for next time):');
    console.log(this.client.session.save());
    
    await this.setupMessageHandler();
  }

  async setupMessageHandler() {
    console.log(`Monitoring channel: ${TARGET_CHANNEL}`);
    
    this.client.addEventHandler(async (event) => {
      const message = event.message;
      
      // Get chat info
      const chat = await message.getChat();
      const chatUsername = chat.username || chat.id;
      
      // Check if message is from target channel
      if (chatUsername !== TARGET_CHANNEL.replace('@', '') && 
          chat.id.toString() !== TARGET_CHANNEL) {
        return;
      }

      // Extract Solana addresses from message
      const text = message.text || '';
      const addresses = this.extractSolanaAddresses(text);
      
      if (addresses.length > 0) {
        await this.handleAddresses(addresses, message);
      }
    }, new NewMessage({}));

    console.log('Bot is now tracking messages...');
  }

  extractSolanaAddresses(text) {
    const matches = text.match(SOLANA_ADDRESS_REGEX);
    if (!matches) return [];
    
    // Filter for valid Solana addresses (additional validation)
    return matches.filter(addr => this.isValidSolanaAddress(addr));
  }

  isValidSolanaAddress(address) {
    // Basic validation: length and character set
    if (address.length < 32 || address.length > 44) return false;
    
    // Solana addresses don't contain 0, O, I, l
    if (/[0OIl]/.test(address)) return false;
    
    return true;
  }

  async handleAddresses(addresses, message) {
    const timestamp = new Date().toISOString();
    
    console.log('\n=== New Solana Address(es) Detected ===');
    console.log(`Time: ${timestamp}`);
    console.log(`Message ID: ${message.id}`);
    console.log(`Sender: ${message.senderId}`);
    
    for (const address of addresses) {
      if (!trackedAddresses.has(address)) {
        trackedAddresses.set(address, {
          firstSeen: timestamp,
          messageId: message.id,
          sender: message.senderId,
        });
        
        console.log(`\nNew Address: ${address}`);
        console.log(`Solscan: https://solscan.io/account/${address}`);
        
        // Send notification to specified user
        await this.sendNotification(address, message);
        
      } else {
        console.log(`\nAddress seen before: ${address}`);
      }
    }
    
    console.log('\n======================================\n');
  }

  async sendNotification(address, originalMessage) {
    // Send notification to the specified user
    try {
      await this.client.sendMessage(NOTIFICATION_USER_ID, {
        message: address,
      });
      
      console.log(`✅ Notification sent to ${NOTIFICATION_USER_ID}: ${address}`);
    } catch (error) {
      console.error('❌ Error sending notification:', error.message);
      
      // Fallback: send to yourself (Saved Messages)
      try {
        await this.client.sendMessage('me', {
          message: address,
        });
      } catch (fallbackError) {
        console.error('❌ Fallback also failed:', fallbackError.message);
      }
    }
  }

  getTrackedAddresses() {
    return Array.from(trackedAddresses.entries());
  }
}

// Main execution
async function main() {
  const tracker = new SolanaTracker();
  
  try {
    await tracker.initialize();
    
    // Keep the bot running
    console.log('\nPress Ctrl+C to stop the bot\n');
    
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

// Run the bot
main();

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\nShutting down...');
  console.log(`Total addresses tracked: ${trackedAddresses.size}`);
  process.exit(0);
});