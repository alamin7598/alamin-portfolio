import React from 'react';
import { motion } from 'motion/react';

/** "Get in Touch" is now the booking section only. */
export const ContactSection = ({ heading, booking }: { heading: React.ReactNode; booking?: React.ReactNode }) => (
  <motion.section initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ duration: 0.6 }} id="contact" className="px-6 py-24 border-t border-fuchsia-200 dark:border-fuchsia-900/30">
    <div className="mx-auto max-w-[1520px]">
      {heading}
      {booking}
    </div>
  </motion.section>
);
