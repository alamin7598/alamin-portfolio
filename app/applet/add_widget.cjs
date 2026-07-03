const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

const widgetCode = `
const WhatsAppWidget = ({ currentLangData, language }: { currentLangData: any, language: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  const phoneNumber = "8801850539299";
  
  const templates = language === 'bn' ? [
    "আসসালামু আলাইকুম, আমি আপনার সার্ভিস সম্পর্কে জানতে চাই।",
    "আমি আপনার সাথে একটি প্রজেক্ট নিয়ে আলোচনা করতে চাই।",
    "আপনার কনসালটেন্সি ফি কত?",
    "আমার আইটি সাপোর্ট প্রয়োজন।"
  ] : [
    "Assalamu Alaikum, I want to know about your services.",
    "I would like to discuss a project with you.",
    "What is your consultancy fee?",
    "I need IT support."
  ];

  const handleTemplateClick = (text: string) => {
    window.open(\`https://wa.me/\${phoneNumber}?text=\${encodeURIComponent(text)}\`, '_blank');
    setIsOpen(false);
  };

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            className="mb-4 bg-white dark:bg-[#0d0436] border border-fuchsia-200 dark:border-fuchsia-900/50 rounded-2xl p-4 shadow-xl shadow-fuchsia-900/10 w-72"
          >
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
              <MessageCircle size={18} className="text-green-500" />
              <span className="font-bold text-slate-800 dark:text-white text-sm">
                {language === 'bn' ? "কিভাবে সাহায্য করতে পারি?" : "How can I help you?"}
              </span>
            </div>
            <div className="space-y-2">
              {templates.map((text, i) => (
                <button 
                  key={i}
                  onClick={() => handleTemplateClick(text)}
                  className="w-full text-left text-xs bg-slate-50 dark:bg-[#05011a] hover:bg-green-50 dark:hover:bg-green-900/20 text-slate-700 dark:text-slate-300 hover:text-green-600 dark:hover:text-green-400 p-2 rounded-lg transition-colors border border-transparent hover:border-green-200 dark:hover:border-green-900/50"
                >
                  {text}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-green-500 hover:bg-green-600 text-white rounded-full flex items-center justify-center shadow-lg shadow-green-500/30 transition-transform hover:scale-110 active:scale-95"
      >
        {isOpen ? <X size={24} /> : <MessageCircle size={28} />}
      </button>
    </div>
  );
};

export default function App() {`;

c = c.replace(/export default function App\(\) \{/g, widgetCode);
fs.writeFileSync('src/App.tsx', c);
