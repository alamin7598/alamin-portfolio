const fs = require('fs');
let c = fs.readFileSync('src/App.tsx', 'utf8');

c = c.replace(
  `<div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl overflow-x-auto">`,
  `<motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl overflow-x-auto">`
);
c = c.replace(
  `          </div>\n        </div>\n      </div>\n    </section>`,
  `          </div>\n        </motion.div>\n      </div>\n    </section>`
);

c = c.replace(
  `<div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl flex-1 flex flex-col justify-center">`,
  `<motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl flex-1 flex flex-col justify-center">`
);
c = c.replace(
  `                  </ResponsiveContainer>\n                </div>\n              </div>`,
  `                  </ResponsiveContainer>\n                </div>\n              </motion.div>`
);

c = c.replace(
  `<div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Core Competencies</h3>`,
  `<motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Core Competencies</h3>`
);
// Only closing for Core Competencies
c = c.replace(
  `                  ))}
                </div>
              </div>`,
  `                  ))}
                </div>
              </motion.div>`
);

c = c.replace(
  `<div className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl flex-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Training & Courses</h3>`,
  `<motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl flex-1">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Training & Courses</h3>`
);
c = c.replace(
  `                  ))}
                </div>
              </div>`,
  `                  ))}
                </div>
              </motion.div>`
);

c = c.replace(
  `<div className="mt-16 bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 text-center uppercase tracking-widest font-display">Development Lifecycle</h3>`,
  `<motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }} transition={{ duration: 0.5 }} className="mt-16 bg-white dark:bg-[#090226] border border-slate-200 dark:border-slate-800 p-8 rounded-2xl">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-8 text-center uppercase tracking-widest font-display">Development Lifecycle</h3>`
);
c = c.replace(
  `              </div>\n\n            </div>\n          </div>\n        </div>\n      </section>`,
  `              </div>\n\n            </div>\n          </motion.div>\n        </div>\n      </section>`
);

fs.writeFileSync('src/App.tsx', c);
