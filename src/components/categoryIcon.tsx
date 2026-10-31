import React from 'react';
import { BookOpen, Briefcase, Building2, Code, Globe, GraduationCap, Heart, Moon, Plane, ShoppingBag, Sparkles, Stamp } from 'lucide-react';

const ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  passport: Stamp, plane: Plane, sparkles: Sparkles, shopping: ShoppingBag, book: BookOpen, graduation: GraduationCap,
  building: Building2, code: Code, heart: Heart, briefcase: Briefcase, moon: Moon, globe: Globe,
};

/** Icon for a project category (by the icon name stored on the category). */
export const CategoryIcon = ({ name, size = 16 }: { name: string; size?: number }) => {
  const I = ICONS[name] || Sparkles;
  return <I size={size} />;
};
