import type { FC } from "hono/jsx";
import type { ProjectWithOwner } from "../../db/queries/projects";

export const ProjectCard: FC<{ project: ProjectWithOwner }> = ({ project }) => {
  let tags: string[] = [];
  try {
    tags = JSON.parse(project.tech_tags_json) as string[];
  } catch {
    tags = [];
  }

  return (
    <article className="rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition overflow-hidden flex flex-col">
      {project.cover_image_url && (
        <a
          href={`/projects/${project.slug}`}
          className="block aspect-[16/9] bg-slate-950 overflow-hidden"
        >
          <img
            src={project.cover_image_url}
            alt={project.title}
            className="w-full h-full object-cover hover:scale-[1.02] transition"
            loading="lazy"
          />
        </a>
      )}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-2">
            <a href={`/u/${project.owner_username}`} className="hover:text-emerald-400">
              @{project.owner_username}
            </a>
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono">
              v{project.version}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-white leading-snug">
            <a href={`/projects/${project.slug}`} className="hover:text-emerald-400 transition">
              {project.title}
            </a>
          </h2>
          <p className="text-sm text-slate-400 mt-1.5 line-clamp-2">{project.tagline}</p>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {tags.slice(0, 4).map((tag) => (
                <a
                  href={`/projects?tag=${encodeURIComponent(tag)}`}
                  className="text-xs px-2 py-0.5 rounded-full bg-slate-800/90 text-slate-300 hover:bg-slate-700"
                >
                  #{tag}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <span>♥ {project.like_count}</span>
            <span>💬 {project.comment_count}</span>
            <span>
              ★ {project.avg_overall.toFixed(1)} ({project.review_count})
            </span>
          </div>
          <span>{project.view_count} views</span>
        </div>
      </div>
    </article>
  );
};
