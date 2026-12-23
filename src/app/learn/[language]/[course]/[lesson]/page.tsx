import type { Metadata } from 'next';
import { courses, getLanguage, getLesson } from '@/lib/signs/languages';
import { pageMeta } from '@/lib/page-meta';
import LessonClient from './LessonClient';

type Params = { language: string; course: string; lesson: string };

export function generateStaticParams(): Params[] {
  return courses.flatMap(course =>
    course.lessons.map(lesson => ({ language: course.language, course: course.id, lesson: lesson.id }))
  );
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { language, course, lesson } = await params;
  const l = getLesson(lesson);
  const name = language.toUpperCase();
  const signs = l?.signs.map(id => id.split('-')[1].toUpperCase()).join(', ');
  return pageMeta(
    `${name} ${l?.title ?? 'lesson'}: free lesson | SignBridge`,
    `Learn ${signs} in ${getLanguage(language)?.name}. See each sign from any side, then copy it.`,
    `/learn/${language}/${course}/${lesson}`,
  );
}

export default async function LessonPage({ params }: { params: Promise<Params> }) {
  const { lesson } = await params;
  return <LessonClient lessonId={lesson} />;
}
