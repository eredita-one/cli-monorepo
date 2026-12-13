"use client";

import { useEffect, useRef, useState } from "react";
import type { Candidate } from "@/lib/clients-api";
import { searchCandidatesAction } from "../actions";

export type CandidateResults =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; items: Candidate[]; total: number };

const IDLE: CandidateResults = { status: "idle" };

/**
 * Busca de pessoas já cadastradas (`/candidates`): vai à API depois de uma pausa na
 * digitação; resposta atrasada é descartada. `type` vazio = qualquer tipo de pessoa.
 */
export function useCandidateSearch(locale: string, type: string) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CandidateResults>(IDLE);
  const requestRef = useRef(0);
  const term = search.trim();

  useEffect(() => {
    const request = ++requestRef.current;
    if (term.length < 2) return;
    const timer = setTimeout(async () => {
      setResults({ status: "loading" });
      const result = await searchCandidatesAction({ lang: locale, search: term, type });
      if (request !== requestRef.current) return;
      setResults(
        result.ok
          ? { status: "done", items: result.data.items, total: result.data.total }
          : { status: "error" },
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [term, type, locale]);

  return { search, setSearch, term, shown: term.length < 2 ? IDLE : results };
}
