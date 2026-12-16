import { createContext, useContext } from 'react';
import type * as Content from './content';

/**
 * The course, handed down by the learn layout. Pages read it from here instead of importing
 * `content.ts`, so the lesson text is bundled once, in the layout's chunk, and only loads when
 * someone opens the Academy (it would otherwise be hoisted into the chunk every visitor loads).
 */
export type Course = Pick<typeof Content, 'MODULES' | 'LESSONS' | 'GLOSSARY' | 'findLesson'>;

export const CourseContext = createContext<Course | null>(null);

export function useCourse(): Course {
  const course = useContext(CourseContext);
  if (!course) throw new Error('useCourse must be used inside the learn layout (CourseLayout).');
  return course;
}
