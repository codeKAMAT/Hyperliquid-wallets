import { Slot } from 'expo-router';
import React from 'react';
import { GLOSSARY, LESSONS, MODULES, findLesson } from './content';
import { type Course, CourseContext } from './course';

const COURSE: Course = { MODULES, LESSONS, GLOSSARY, findLesson };

/** Route layout for /learn: provides the course to the Academy and lesson pages. */
export default function CourseLayout() {
  return (
    <CourseContext.Provider value={COURSE}>
      <Slot />
    </CourseContext.Provider>
  );
}
