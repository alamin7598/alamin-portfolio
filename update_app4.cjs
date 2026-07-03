const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

if (!c.includes('import { animate, useInView }')) {
  c = c.replace(
    "import { motion, useScroll, useSpring } from 'motion/react';",
    "import { motion, useScroll, useSpring, animate, useInView } from 'motion/react';"
  );
}

// Add Star and Clock icons if not present
c = c.replace(
  "Github, Printer, Filter, Languages, Linkedin, Facebook, Twitter, ArrowUp",
  "Github, Printer, Filter, Languages, Linkedin, Facebook, Twitter, ArrowUp, Star, Clock, FolderGit2"
);

// Add AnimatedCounter component
const counterCode = `
// --- Animated Counter Component ---
const AnimatedCounter = ({ from, to, duration = 2 }: { from: number, to: number, duration?: number }) => {
  const nodeRef = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(nodeRef, { once: true });

  React.useEffect(() => {
    if (inView) {
      const controls = animate(from, to, {
        duration,
        onUpdate(value) {
          if (nodeRef.current) {
            nodeRef.current.textContent = value.toFixed(0);
          }
        },
      });
      return () => controls.stop();
    }
  }, [from, to, duration, inView]);

  return <span ref={nodeRef}>{from}</span>;
};
`;

c = c.replace("// --- Typewriter Hook ---", counterCode + "\n// --- Typewriter Hook ---");

// Also import React
if (!c.includes("import React, ")) {
  c = c.replace("import { useState, useEffect }", "import React, { useState, useEffect }");
}

fs.writeFileSync('src/App.tsx', c);
