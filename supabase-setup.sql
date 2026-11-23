create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  score smallint not null constraint quiz_attempts_score_check check (score between 0 and 10),
  total_questions smallint not null default 8
    constraint quiz_attempts_total_questions_check check (total_questions between 1 and 40),
  mistake_topics text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint allowed_topics check (
    mistake_topics <@ array[
      'Социальная инженерия', 'Шантаж', 'Аккаунт', 'Фишинг', 'MFA',
      'Поддельный голос', 'QR-код', 'Wi‑Fi', 'Несколько угроз', 'Личные данные'
    ]
  )
);

-- Для уже созданной базы: старые результаты относились к тесту из 10 вопросов,
-- а все новые результаты относятся к тесту из 8 вопросов.
alter table public.quiz_attempts
  add column if not exists total_questions smallint;

update public.quiz_attempts
set total_questions = 10
where total_questions is null;

alter table public.quiz_attempts
  alter column total_questions set default 8,
  alter column total_questions set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'quiz_attempts_total_questions_check'
      and conrelid = 'public.quiz_attempts'::regclass
  ) then
    alter table public.quiz_attempts
      add constraint quiz_attempts_total_questions_check
      check (total_questions between 1 and 40);
  end if;
end
$$;

alter table public.quiz_attempts enable row level security;

grant insert on public.quiz_attempts to anon;

drop policy if exists "Anyone can add anonymous quiz results"
on public.quiz_attempts;

create policy "Anyone can add anonymous quiz results"
on public.quiz_attempts
for insert
to anon
with check (
  total_questions = 8
  and score between 0 and total_questions
  and cardinality(mistake_topics) between 0 and total_questions
);

create or replace function public.get_quiz_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'attempts', count(*),
    'averagePercent', coalesce(round(avg(score * 100.0 / total_questions))::integer, 0),
    'difficultTopics', coalesce(
      (
        select jsonb_agg(topic)
        from (
          select topic
          from public.quiz_attempts
          cross join lateral unnest(mistake_topics) as topic
          group by topic
          order by count(*) desc, topic
          limit 3
        ) as ranked_topics
      ),
      '[]'::jsonb
    )
  )
  from public.quiz_attempts;
$$;

revoke all on function public.get_quiz_stats() from public, anon, authenticated;
grant execute on function public.get_quiz_stats() to anon;
