"""
question_bank_loader.py
===============================================================================
Unified Question Bank Loader for all NeuroPrep Interview Tracks.
Loads:
  1. `src/data/adaptiveQuestionBank1400.json` (14 tracks x 100 questions = 1,400)
  2. Any optional `.csv` question bank files in `backend/data/*.csv` or `src/data/*.csv`
     (columns: track/category, question, difficulty, adaptiveAction, evaluationGuide).

Provides config-aware, difficulty-calibrated, deduplicated question selection
for every interview type: hr, tech, dsa, system_design, behavioral, gd, resume,
aptitude, communication, ai_ml, devops, cloud, cybersec, qa, and custom.
===============================================================================
"""

from __future__ import annotations

import csv
import glob
import json
import os
import random
import re
from typing import Any, Dict, List, Optional, Set

_PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
_JSON_BANK_PATH = os.path.join(_PROJECT_ROOT, "src", "data", "adaptiveQuestionBank1400.json")

TRACK_ALIASES: Dict[str, str] = {
    "group_discussion": "gd",
    "cybersecurity": "cybersec",
    "coding": "dsa",
    "lld": "system_design",
    "managerial": "behavioral",
    "project": "resume",
}

_BANK_CACHE: Optional[Dict[str, List[Dict[str, Any]]]] = None


def normalize_track_id(track_id: Optional[str]) -> str:
    t = str(track_id or "hr").lower().strip()
    return TRACK_ALIASES.get(t, t)


def load_question_bank() -> Dict[str, List[Dict[str, Any]]]:
    """Loads and caches the 1,400-question JSON bank + any CSV question banks."""
    global _BANK_CACHE
    if _BANK_CACHE is not None:
        return _BANK_CACHE

    bank: Dict[str, List[Dict[str, Any]]] = {}

    # 1. Load primary 1,400-question JSON bank
    if os.path.exists(_JSON_BANK_PATH):
        try:
            with open(_JSON_BANK_PATH, "r", encoding="utf-8") as f:
                raw = json.load(f)
            for k, v in raw.items():
                qs = v.get("questions", []) if isinstance(v, dict) else (v if isinstance(v, list) else [])
                bank[normalize_track_id(k)] = list(qs)
        except Exception as e:
            print(f"[QuestionBank] JSON load note: {e}")

    # 2. Merge any CSV question files (backend/data/*.csv or src/data/*.csv)
    csv_patterns = [
        os.path.join(_PROJECT_ROOT, "backend", "data", "*.csv"),
        os.path.join(_PROJECT_ROOT, "src", "data", "*.csv"),
    ]
    for pattern in csv_patterns:
        for csv_path in glob.glob(pattern):
            try:
                with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
                    reader = csv.DictReader(f)
                    for idx, row in enumerate(reader):
                        q_text = (row.get("question") or row.get("Question") or "").strip()
                        if not q_text:
                            continue
                        t_raw = row.get("track") or row.get("trackId") or row.get("category") or row.get("Category") or "hr"
                        t_id = normalize_track_id(t_raw)
                        bank.setdefault(t_id, []).append({
                            "id": row.get("id") or f"csv-{t_id}-{idx}",
                            "question": q_text,
                            "difficulty": (row.get("difficulty") or row.get("Difficulty") or "Medium").strip(),
                            "adaptiveAction": (row.get("adaptiveAction") or "").strip(),
                            "evaluationGuide": (row.get("evaluationGuide") or "").strip(),
                        })
            except Exception as e:
                print(f"[QuestionBank] CSV load note ({csv_path}): {e}")

    _BANK_CACHE = bank
    return _BANK_CACHE


def _extract_config_keywords(config: Optional[Dict[str, Any]]) -> Set[str]:
    if not config:
        return set()
    fields = [
        "role", "company", "techSubjects", "dsaTopics", "aimlTopics",
        "devopsTools", "cloudProvider", "cloudServices", "securityDomains",
        "qaTools", "testingTypes", "gdTopic", "hrPracticeTopic",
        "systemToDesign", "designFocus", "modelType", "codingLang",
    ]
    tokens: Set[str] = set()
    for key in fields:
        val = config.get(key)
        if isinstance(val, list):
            val = " ".join(str(x) for x in val)
        if val:
            for w in re.findall(r"[a-zA-Z0-9\+\#]{3,}", str(val).lower()):
                tokens.add(w)
    return tokens


def get_bank_question(
    track_id: str,
    difficulty: Optional[str] = None,
    asked_questions: Optional[Set[str]] = None,
    config: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """
    Returns a track-specific, difficulty-filtered, config-relevant question
    from the 1,400-question bank / CSV files, avoiding already-asked questions.
    """
    bank = load_question_bank()
    norm_track = normalize_track_id(track_id)
    asked = {q.strip().lower() for q in (asked_questions or set())}

    if norm_track == "custom":
        pool: List[Dict[str, Any]] = []
        for sub_track in ("tech", "dsa", "system_design", "behavioral", "hr"):
            pool.extend(bank.get(sub_track, []))
    else:
        pool = list(bank.get(norm_track, []))

    if not pool:
        pool = list(bank.get("hr", []))
    if not pool:
        return None

    # Filter out already-asked questions
    unasked = [q for q in pool if q.get("question", "").strip().lower() not in asked]
    if not unasked:
        unasked = pool

    # Difficulty filter
    if difficulty:
        diff_lower = difficulty.lower()
        target = (
            "Easy" if any(w in diff_lower for w in ("easy", "beginner", "fresher"))
            else "Hard" if any(w in diff_lower for w in ("hard", "advanced", "senior"))
            else "Medium"
        )
        diff_pool = [q for q in unasked if str(q.get("difficulty", "Medium")).lower() == target.lower()]
        if diff_pool:
            unasked = diff_pool

    # Score by overlap with user configuration keywords
    cfg_tokens = _extract_config_keywords(config)
    if cfg_tokens:
        scored = []
        for q in unasked:
            q_text = q.get("question", "").lower()
            hits = sum(1 for tok in cfg_tokens if tok in q_text)
            scored.append((hits, q))
        scored.sort(key=lambda x: x[0], reverse=True)
        top_hits = scored[0][0]
        if top_hits > 0:
            best_candidates = [q for h, q in scored if h == top_hits][:12]
            return random.choice(best_candidates)

    return random.choice(unasked[:25]) if len(unasked) > 25 else random.choice(unasked)
