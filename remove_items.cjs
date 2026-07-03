const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

// Remove Resume and Contact from english nav
c = c.replace(
  `            { name: 'Profile', href: '#profile' },\n            { name: 'Resume', href: '#resume' },\n            { name: 'Journey', href: '#journey' },`,
  `            { name: 'Profile', href: '#profile' },\n            { name: 'Journey', href: '#journey' },`
);

c = c.replace(
  `            { name: 'Feedback', href: '#testimonials' },\n            { name: 'Contact', href: '#contact' }\n        ],`,
  `            { name: 'Feedback', href: '#testimonials' }\n        ],`
);

// Remove from bengali nav
c = c.replace(
  `            { name: 'প্রোফাইল', href: '#profile' },\n            { name: 'রেজুমে', href: '#resume' },\n            { name: 'যাত্রা', href: '#journey' },`,
  `            { name: 'প্রোফাইল', href: '#profile' },\n            { name: 'যাত্রা', href: '#journey' },`
);

c = c.replace(
  `            { name: 'মতামত', href: '#testimonials' },\n            { name: 'যোগাযোগ', href: '#contact' }\n        ],`,
  `            { name: 'মতামত', href: '#testimonials' }\n        ],`
);

// Remove the subtitle from the logo area
c = c.replace(
  `              </div>\n              <span className="text-[9px] text-fuchsia-500 uppercase tracking-[0.2em] mt-1 hidden sm:block">Quran Instructor & IT Manager</span>\n            </div>`,
  `              </div>\n            </div>`
);

fs.writeFileSync('src/App.tsx', c);
