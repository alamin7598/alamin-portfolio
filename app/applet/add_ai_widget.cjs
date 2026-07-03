const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');
const widgetCode = `
const AiChatbotWidget = ({ currentLangData, language }: { currentLangData: any, language: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{role: 'user'|'bot', text: string}[]>([
    { role: 'bot', text: language === 'bn' ? 'আসসালামু আলাইকুম! আমি আল আমিনের এআই অ্যাসিস্ট্যান্ট। আমি আপনাকে কীভাবে সাহায্য করতে পারি?' : 'Assalamu Alaikum! I am Al Amin\\'s AI Assistant. How can I help you?' }
  ]);
  const [input, setInput] = useState('');

  const handleSend = () => {
    if (!input.trim()) return;
    setMessages(prev => [...prev, { role: 'user', text: input }]);
    const currentInput = input;
    setInput('');
    
    // Simple simulated AI response based on keywords
    setTimeout(() => {
      let reply = language === 'bn' ? 'দুঃখিত, আমি বর্তমানে শুধু সাধারণ তথ্যের জন্য প্রোগ্রাম করা। আপনার যদি বিশেষ কিছু জানার থাকে তবে অনুগ্রহ করে WhatsApp এ যোগাযোগ করুন।' : 'Sorry, I am currently programmed for basic info only. If you need specific details, please contact via WhatsApp.';
      const lowerInput = currentInput.toLowerCase();
      if (lowerInput.includes('fee') || lowerInput.includes('ফি')) {
         reply = language === 'bn' ? 'আমার কনসালটেন্সি ফি সাধারণত সেবার উপর নির্ভর করে। বিস্তারিত জানতে WhatsApp এ মেসেজ দিন।' : 'My consultancy fee depends on the service. Please message on WhatsApp for details.';
      } else if (lowerInput.includes('skill') || lowerInput.includes('দক্ষতা')) {
         reply = language === 'bn' ? 'আমি ফুল স্ট্যাক ওয়েব ডেভেলপমেন্ট, আইটি ম্যানেজমেন্ট এবং ইসলামিক নির্দেশনায় দক্ষ।' : 'I am skilled in Full-Stack Web Development, IT Management, and Islamic Instruction.';
      } else if (lowerInput.includes('hello') || lowerInput.includes('hi') || lowerInput.includes('সালাম')) {
         reply = language === 'bn' ? 'ওয়ালাইকুম আসসালাম! বলুন কীভাবে সহায়তা করতে পারি?' : 'Hello! How can I assist you today?';
      }
      setMessages(prev => [...prev, { role: 'bot', text: reply }]);
    }, 1000);
  };

  return (
    <div className="fixed bottom-6 left-6 z-[100] flex flex-col items-start">
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            className="mb-4 bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl shadow-xl shadow-fuchsia-900/10 w-80 overflow-hidden flex flex-col h-96"
          >
            <div className="flex items-center gap-2 p-4 bg-fuchsia-600 text-white">
              <Sparkles size={18} />
              <span className="font-bold text-sm">
                {language === 'bn' ? 'এআই অ্যাসিস্ট্যান্ট' : 'AI Assistant'}
              </span>
              <button onClick={() => setIsOpen(false)} className="ml-auto hover:bg-fuchsia-700 p-1 rounded-md">
                <X size={16} />
              </button>
            </div>
            
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50 dark:bg-[#05011a]">
              {messages.map((msg, idx) => (
                <div key={idx} className={\`flex \${msg.role === 'user' ? 'justify-end' : 'justify-start'}\`}>
                  <div className={\`max-w-[80%] rounded-2xl px-3 py-2 text-sm \${msg.role === 'user' ? 'bg-fuchsia-500 text-white rounded-tr-sm' : 'bg-white dark:bg-[#0d0436] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-tl-sm'}\`}>
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>
            
            <div className="p-3 bg-white dark:bg-[#0d0436] border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <input 
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSend()}
                placeholder={language === 'bn' ? 'মেসেজ টাইপ করুন...' : 'Type a message...'}
                className="flex-1 bg-slate-100 dark:bg-[#05011a] border border-slate-200 dark:border-slate-800 rounded-full px-4 py-2 text-sm outline-none focus:border-fuchsia-500 dark:text-white"
              />
              <button 
                onClick={handleSend}
                className="w-9 h-9 rounded-full bg-fuchsia-500 text-white flex items-center justify-center shrink-0 hover:bg-fuchsia-600 transition-colors"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-fuchsia-600 hover:bg-fuchsia-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-fuchsia-500/30 transition-transform hover:scale-110 active:scale-95"
      >
        {isOpen ? <X size={24} /> : <Sparkles size={28} />}
      </button>
    </div>
  );
};
`

c = c.replace(/export default function App\(\) \{/g, widgetCode + '\n\nexport default function App() {');
c = c.replace(/<WhatsAppWidget currentLangData=\{currentLangData\} language=\{language\} \/>/, '<WhatsAppWidget currentLangData={currentLangData} language={language} />\n      <AiChatbotWidget currentLangData={currentLangData} language={language} />');
fs.writeFileSync('src/App.tsx', c);
