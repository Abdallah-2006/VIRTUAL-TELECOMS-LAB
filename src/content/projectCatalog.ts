import type { Project } from '../types';
import { validateImportedProject } from '../project/projectFormat';

const projectFiles = import.meta.glob('./projects/*.json', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

export const referenceProjects: Project[] = Object.entries(projectFiles).flatMap(([path, raw]) => {
  try {
    const project = validateImportedProject(JSON.parse(raw) as unknown);
    return [{ ...project, name: project.name || path.split('/').pop()?.replace(/\.json$/i, '') || 'Reference project' }];
  } catch (error) {
    console.warn(`Ignoring invalid reference project ${path}:`, error);
    return [];
  }
});
