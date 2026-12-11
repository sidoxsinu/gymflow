import { useEffect, useState } from 'react';
import { fallbackExerciseCatalog } from '../features/workout/exerciseCatalog.js';
import type { ExerciseGuideItem } from '../features/workout/exerciseCatalog.js';
import { BrandWordmark } from '../ui/components.js';
import { ModalDialog } from '../ui/feedback.js';
import { AnimatedContent, StaggerGroup } from '../ui/motion.js';
import { BookIcon, ChevronLeftIcon, DumbbellIcon, EquipmentGlyph, SearchIcon } from '../ui/icons.js';
import '../ui/ui.css';

export default function ExerciseLibraryRoute({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [exercises, setExercises] = useState<ExerciseGuideItem[]>(fallbackExerciseCatalog);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string>('all');
  const [selected, setSelected] = useState<ExerciseGuideItem | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/exercises')
      .then((res) => (res.ok ? res.json() as Promise<{ exercises?: ExerciseGuideItem[] }> : null))
      .then((data) => {
        if (active && Array.isArray(data?.exercises) && data.exercises.length > 0) {
          setExercises(data.exercises);
        }
      })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const muscles = ['all', 'Chest', 'Back', 'Quads', 'Glutes', 'Shoulders', 'Core', 'Cardio'];
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = exercises.filter((item) => {
    const allMuscles = [...item.primaryMuscles, ...item.secondaryMuscles];
    if (muscleFilter !== 'all' && !allMuscles.some((m) => m.toLowerCase().includes(muscleFilter.toLowerCase()))) return false;
    if (!normalizedQuery) return true;
    return item.name.toLowerCase().includes(normalizedQuery)
      || (item.equipmentLabel ?? '').toLowerCase().includes(normalizedQuery)
      || allMuscles.some((m) => m.toLowerCase().includes(normalizedQuery));
  });

  return (
    <div className="gf-demo-page">
      <header className="gf-subpage-header">
        <div className="gf-subpage-left">
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" onClick={() => onNavigate('/')}>
            <ChevronLeftIcon size={16} />
            <span>Home</span>
          </button>
          <BrandWordmark subtitle="Exercise Library" />
        </div>
        <nav className="gf-subpage-nav" aria-label="Library navigation">
          <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={() => onNavigate('/plan')}>
            <DumbbellIcon size={15} />
            <span>Build Plan</span>
          </button>
        </nav>
      </header>

      <main className="gf-library-main">
        <AnimatedContent className="gf-card gf-library-toolbar" distance={14} duration={0.36}>
          <div>
            <h1>Exercise Library</h1>
            <p className="gf-card-sub gf-num">
              {loading ? 'Loading library…' : `${filtered.length} of ${exercises.length} movements`}
            </p>
          </div>
          <div className="gf-library-filters">
            <div className="gf-search-field">
              <SearchIcon size={16} className="gf-search-field-icon" />
              <input
                type="search"
                className="gf-input gf-input--with-icon"
                aria-label="Search exercises"
                placeholder="Search movement, muscle, or gear…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="gf-filter-pills" role="group" aria-label="Filter by muscle">
              {muscles.map((muscle) => (
                <button
                  key={muscle}
                  type="button"
                  className={`gf-pill-tab ${muscleFilter === muscle ? 'is-active' : ''}`}
                  onClick={() => setMuscleFilter(muscle)}
                >
                  {muscle === 'all' ? 'All Muscles' : muscle}
                </button>
              ))}
            </div>
          </div>
        </AnimatedContent>

        {filtered.length === 0 ? (
          <div className="gf-card gf-empty-box">
            <p className="gf-empty-title">No matching exercises</p>
            <p className="gf-empty-desc">Try clearing the search query or switching muscle filters.</p>
            <button type="button" className="gf-btn gf-btn--secondary" onClick={() => { setQuery(''); setMuscleFilter('all'); }}>
              Reset filters
            </button>
          </div>
        ) : (
          <StaggerGroup triggerKey={`${muscleFilter}-${normalizedQuery}`} className="gf-library-grid" distance={12} stagger={0.03}>
            {filtered.map((item) => (
              <article key={item.key} className={`gf-card gf-library-card gf-interactive-card ${selected?.key === item.key ? 'is-selected' : ''}`}>
                <div className="gf-library-card-head">
                  <span className="gf-icon-badge" aria-hidden="true">
                    <EquipmentGlyph name={item.name} size={18} />
                  </span>
                  <span className="gf-inline-tag">{item.source === 'wger' ? 'wger.de' : 'Curated'}</span>
                </div>
                <h2>{item.name}</h2>
                <p className="gf-card-sub gf-library-card-meta">
                  {item.primaryMuscles.join(', ')}
                  {item.secondaryMuscles.length ? ` · ${item.secondaryMuscles.join(', ')}` : ''}
                  {item.equipmentLabel ? ` · ${item.equipmentLabel}` : ''}
                </p>
                <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm gf-library-card-cta" onClick={() => setSelected(item)}>
                  <BookIcon size={15} />
                  <span>Form cues</span>
                </button>
              </article>
            ))}
          </StaggerGroup>
        )}
      </main>
      <ModalDialog
        open={Boolean(selected)}
        title={selected?.name ?? ''}
        subtitle={selected ? `${selected.primaryMuscles.join(', ')}${selected.secondaryMuscles.length ? ` · Secondary: ${selected.secondaryMuscles.join(', ')}` : ''}` : undefined}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="gf-library-cues">
            {selected.equipmentLabel && <p className="gf-card-sub" style={{ marginBottom: 10 }}>Equipment: <strong>{selected.equipmentLabel}</strong></p>}
            <ul>
              {selected.cues.map((cue, idx) => <li key={idx}>{cue}</li>)}
            </ul>
            <button type="button" className="gf-btn gf-btn--primary gf-btn--sm" onClick={() => { setSelected(null); onNavigate('/plan'); }}>
              Use in a workout plan
            </button>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
