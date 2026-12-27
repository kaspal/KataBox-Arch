//! Badges (I6): the counts from what the user has done, then `ka_core::badges::badges`. Nothing
//! is stored for a badge; it's earned again from the same progress every time.

use ka_core::badges::{Badge, Counts, badges};

use crate::{App, AppError, Result};

impl App {
    pub async fn badges(&self) -> Result<Vec<Badge>> {
        let problems = self.list_problems().await?;
        let mut tracks: Vec<(String, u32, u32)> = Vec::new();
        for p in problems.iter().filter(|p| p.pack.is_none()) {
            let solved = u32::from(p.status.as_deref() == Some("solved"));
            match tracks.iter_mut().find(|t| t.0 == p.track) {
                Some(t) => {
                    t.1 += solved;
                    t.2 += 1;
                }
                None => tracks.push((p.track.clone(), solved, 1)),
            }
        }
        let with_challenge: Vec<_> = problems
            .iter()
            .filter(|p| p.pack.is_none() && p.challenge.is_some())
            .collect();
        let challenges = (
            with_challenge
                .iter()
                .filter(|p| p.challenge.as_ref().is_some_and(|c| c.solved))
                .count() as u32,
            with_challenge.len() as u32,
        );
        let strict = (
            problems
                .iter()
                .filter(|p| p.pack.is_none() && p.strict.as_ref().is_some_and(|s| s.passed))
                .count() as u32,
            problems
                .iter()
                .filter(|p| p.pack.is_none() && p.strict.is_some())
                .count() as u32,
        );
        let outages = self.list_outages().await?;
        let replays = (
            outages.iter().filter(|o| o.solved).count() as u32,
            outages.len() as u32,
        );
        let samples = self.list_samples().await?;
        let played = self.user.reads("sample").await.map_err(AppError::from)?;
        let lessons = (
            samples.iter().filter(|s| played.contains(&s.id)).count() as u32,
            samples.len() as u32,
        );
        let drills: u32 = self.drills(None).await?.len() as u32;
        let done = self
            .estimate_statuses()
            .await?
            .iter()
            .filter(|s| s.done)
            .count() as u32;
        let interviews = self
            .user
            .reads("interview")
            .await
            .map_err(AppError::from)?
            .len() as u32;
        // N4: twists of the built-in problems, solved as `<problem>~<twist>`.
        let statuses = self.user.problem_statuses().await.map_err(AppError::from)?;
        let mut twists = (0u32, 0u32);
        for p in problems.iter().filter(|p| p.pack.is_none()) {
            for t in &p.twists {
                twists.1 += 1;
                let id = ka_core::twist::twist_problem_id(&p.id, t);
                if statuses
                    .iter()
                    .any(|s| s.problem_id == id && s.status == "solved")
                {
                    twists.0 += 1;
                }
            }
        }
        Ok(badges(&Counts {
            twists,
            tracks,
            challenges,
            strict,
            replays,
            lessons: (lessons.0, lessons.1),
            estimation: (done.min(drills), drills),
            interviews,
        }))
    }
}
