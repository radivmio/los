import Link from "next/link";
import {
  WEEKDAY_LABELS,
  dayLabel,
  groupEntriesByDate,
  taskEntries,
  weekRangeLabel,
  type CalendarWeekDay,
} from "@/lib/domain/calendar";
import {
  HOME_TOP_SHORTCUTS_LIMIT,
  homeProjects,
  tasksDueOn,
  topVisitedSites,
} from "@/lib/domain/home";
import type { Project } from "@/lib/domain/project";
import { siteHostname, type Site } from "@/lib/domain/site";
import { ENERGY_LABELS, type Task } from "@/lib/domain/task";
import { formatDuration, getInitials } from "@/lib/format";
import { ProjectCard } from "./ProjectCard";
import { TrackedSiteLink } from "./TrackedSiteLink";

interface HomeDashboardProps {
  sites: Site[];
  tasks: Task[];
  projects: Project[];
  todayKey: string;
  weekDays: CalendarWeekDay[];
}

export function HomeDashboard({
  sites,
  tasks,
  projects,
  todayKey,
  weekDays,
}: HomeDashboardProps) {
  const topSites = topVisitedSites(sites);
  const visibleProjects = homeProjects(projects);
  const todayTasks = tasksDueOn(tasks, todayKey);
  const entriesByDate = groupEntriesByDate(taskEntries(tasks));
  const weekEntryCount = weekDays.reduce(
    (count, day) => count + (entriesByDate.get(day.dateKey)?.length ?? 0),
    0,
  );
  const totalVisits = sites.reduce((sum, site) => sum + site.visits, 0);
  const openToday = todayTasks.filter((task) => task.status === "open").length;
  const doneToday = todayTasks.length - openToday;

  return (
    <div className="page home-page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Home</p>
          <h1>{dayLabel(todayKey)}</h1>
          <p className="page-subtitle">
            Your fastest way into the day: the shortcuts you reach for most, tasks due
            today, and the week ahead.
          </p>
        </div>
        <div className="stat-strip" aria-label="Home summary">
          <div className="stat">
            <span className="stat__value">{totalVisits}</span>
            <span className="stat__label">
              {totalVisits === 1 ? "visit" : "visits"}
            </span>
          </div>
          <div className="stat">
            <span className="stat__value">{openToday}</span>
            <span className="stat__label">
              {openToday === 1 ? "task open today" : "tasks open today"}
            </span>
          </div>
          <div className="stat">
            <span className="stat__value">{weekEntryCount}</span>
            <span className="stat__label">
              {weekEntryCount === 1 ? "entry this week" : "entries this week"}
            </span>
          </div>
        </div>
      </header>

      <div className="home-layout">
        <section
          className="card home-panel"
          aria-labelledby="home-shortcuts-heading"
        >
          <div className="home-panel__head">
            <div>
              <p className="eyebrow">Most visited</p>
              <h2 id="home-shortcuts-heading">Top shortcuts</h2>
            </div>
            <Link href="/shortcuts" className="home-panel__link">
              Manage shortcuts
            </Link>
          </div>

          {topSites.length === 0 ? (
            <div className="home-empty">
              <p className="empty__title">No shortcuts yet</p>
              <p className="empty__text">
                Add the sites you open most and track how often you use them.
              </p>
              <Link href="/shortcuts" className="btn btn-primary btn-sm">
                Add shortcuts
              </Link>
            </div>
          ) : (
            <>
              <ol className="home-shortcut-list" aria-label="Top used shortcuts">
                {topSites.map((site, index) => (
                  <li key={site.id} className="home-shortcut">
                    <span className="home-shortcut__rank" aria-hidden="true">
                      {index + 1}
                    </span>
                    <TrackedSiteLink site={site} className="home-shortcut__link">
                      <span
                        className="site-card__icon home-shortcut__icon"
                        aria-hidden="true"
                      >
                        {getInitials(site.title)}
                      </span>
                      <span className="home-shortcut__body">
                        <span className="home-shortcut__title">{site.title}</span>
                        <span className="home-shortcut__host">
                          {siteHostname(site.url)}
                        </span>
                      </span>
                      <span className="home-shortcut__visits">
                        {site.visits} {site.visits === 1 ? "visit" : "visits"}
                      </span>
                    </TrackedSiteLink>
                  </li>
                ))}
              </ol>
              <p className="home-panel__foot">
                {sites.length > topSites.length
                  ? `Top ${HOME_TOP_SHORTCUTS_LIMIT} of ${sites.length} shortcuts. `
                  : ""}
                Visits are counted when you open a shortcut.
              </p>
            </>
          )}
        </section>

        <section className="card home-panel" aria-labelledby="home-today-heading">
          <div className="home-panel__head">
            <div>
              <p className="eyebrow">Due today</p>
              <h2 id="home-today-heading">Today&apos;s tasks</h2>
            </div>
            <Link href="/tasks" className="home-panel__link">
              Open tasks
            </Link>
          </div>

          {todayTasks.length === 0 ? (
            <div className="home-empty">
              <p className="empty__title">Nothing due today</p>
              <p className="empty__text">
                Your day is clear. Add a task or check the inbox for what is coming
                up.
              </p>
              <Link href="/tasks" className="btn btn-ghost btn-sm">
                Open tasks
              </Link>
            </div>
          ) : (
            <>
              <p className="home-panel__summary">
                {openToday} open {"\u00b7"} {doneToday} done
              </p>
              <ul className="home-task-list" aria-label="Tasks due today">
                {todayTasks.map((task) => {
                  const done = task.status === "done";
                  return (
                    <li
                      key={task.id}
                      className={`home-task${done ? " home-task--done" : ""}`}
                    >
                      <div className="home-task__head">
                        <span
                          className={`home-task__status home-task__status--${
                            done ? "done" : "open"
                          }`}
                          aria-hidden="true"
                        >
                          {done ? "\u2713" : ""}
                        </span>
                        <span className="sr-only">{done ? "Done: " : "Open: "}</span>
                        <h3 className="home-task__title">{task.title}</h3>
                        {done && (
                          <span className="status-chip status-chip--archived">Done</span>
                        )}
                      </div>
                      {task.tags.length > 0 && (
                        <div
                          className="tag-list"
                          aria-label={`Tags for ${task.title}`}
                        >
                          {task.tags.map((tag) => (
                            <span key={tag} className="tag-chip">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="home-task__meta">
                        <span>{formatDuration(task.timeMinutes)}</span>
                        <span className={`energy-badge energy-badge--${task.energy}`}>
                          {ENERGY_LABELS[task.energy]}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>

      <section
        className="card home-panel home-projects"
        aria-labelledby="home-projects-heading"
      >
        <div className="home-panel__head">
          <div>
            <p className="eyebrow">Projects</p>
            <h2 id="home-projects-heading">Projects</h2>
          </div>
          <Link href="/projects" className="home-panel__link">
            Open projects
          </Link>
        </div>

        {projects.length === 0 ? (
          <div className="home-empty">
            <p className="empty__title">No projects yet</p>
            <p className="empty__text">
              Group work into projects with roles, people, tasks, and a shared calendar.
            </p>
            <Link href="/projects" className="btn btn-primary btn-sm">
              Add a project
            </Link>
          </div>
        ) : (
          <>
            <ul className="projects-grid home-projects__grid" aria-label="Projects on Home">
              {visibleProjects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </ul>
            {projects.length > visibleProjects.length && (
              <p className="home-panel__foot">
                Showing {visibleProjects.length} of {projects.length} projects. Open projects
                to see the rest.
              </p>
            )}
          </>
        )}
      </section>

      <section className="card home-panel home-week" aria-labelledby="home-week-heading">
        <div className="home-panel__head">
          <div>
            <p className="eyebrow">This week</p>
            <h2 id="home-week-heading">{weekRangeLabel(weekDays)}</h2>
          </div>
          <Link href="/calendar" className="home-panel__link">
            Open calendar
          </Link>
        </div>

        <ol className="home-week__days" aria-label="This week's calendar">
          {weekDays.map((day) => {
            const dayEntries = entriesByDate.get(day.dateKey) ?? [];
            const isToday = day.dateKey === todayKey;
            return (
              <li
                key={day.dateKey}
                className={`home-week-day${isToday ? " home-week-day--today" : ""}`}
              >
                <div className="home-week-day__head">
                  <span className="home-week-day__weekday">
                    {WEEKDAY_LABELS[day.weekday]}
                  </span>
                  <span className="home-week-day__number">{day.day}</span>
                  {isToday && (
                    <span className="home-week-day__today">Today</span>
                  )}
                </div>
                {dayEntries.length === 0 ? (
                  <p className="home-week-day__empty">Free</p>
                ) : (
                  <ul className="home-week-day__entries">
                    {dayEntries.slice(0, 3).map((entry) => (
                      <li
                        key={entry.id}
                        className={`home-week-entry home-week-entry--${
                          entry.energy ?? "none"
                        }${entry.status === "done" ? " home-week-entry--done" : ""}`}
                        title={entry.title}
                      >
                        {entry.title}
                      </li>
                    ))}
                    {dayEntries.length > 3 && (
                      <li className="home-week-day__more">
                        +{dayEntries.length - 3} more
                      </li>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
