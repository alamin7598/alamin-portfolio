const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

const toastState = `
  const [toastMessage, setToastMessage] = useState('');
  
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(''), 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);
`;

c = c.replace(
  "const [showScroll, setShowScroll] = useState(false);",
  "const [showScroll, setShowScroll] = useState(false);" + toastState
);

c = c.replace(
  "alert(language === 'en' ? 'Form submitted successfully!' : 'সফলভাবে জমা দেওয়া হয়েছে!');",
  "setToastMessage(language === 'en' ? 'Message sent successfully!' : 'সফলভাবে বার্তা পাঠানো হয়েছে!');"
);

const toastUI = `
      {/* Toast Notification */}
      <motion.div 
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: toastMessage ? 1 : 0, y: toastMessage ? 0 : 50, scale: toastMessage ? 1 : 0.9 }}
        transition={{ duration: 0.3 }}
        className={\`fixed bottom-8 left-1/2 -translate-x-1/2 z-50 pointer-events-none\`}
      >
        <div className="bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 border border-slate-800">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      </motion.div>
`;

c = c.replace(
  "{/* Back to Top Button */}",
  toastUI + "\n      {/* Back to Top Button */}"
);

fs.writeFileSync('src/App.tsx', c);
