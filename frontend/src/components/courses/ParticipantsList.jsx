import { useMemo, useState } from "react";
import { Mail, Search, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { avatarColorFrom, initialsFrom } from "@/utils/avatar";
import { normalize } from "@/utils/search";

// Au-delà, un champ de recherche aide à retrouver quelqu'un
const SEARCH_FROM = 10;

/** Photo Moodle choisie par la personne (pas la silhouette par défaut de Moodle) */
function photoOf(participant) {
  const url = participant.profileImageUrl;
  if (!url || /theme\/image\.php|\/u\/f[123](\b|$)/.test(url)) return null;
  return url;
}

function ParticipantRow({ participant, isMe, showEmail }) {
  const photo = photoOf(participant);
  return (
    <li className="flex items-center gap-3 py-3">
      <Avatar className="h-9 w-9">
        {photo && <AvatarImage src={photo} alt="" className="object-cover" />}
        <AvatarFallback className={`bg-linear-to-br ${avatarColorFrom(participant.fullname)} text-xs font-bold text-white`}>
          {initialsFrom(participant.fullname)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {participant.fullname}
          {isMe && <span className="ml-2 text-xs font-normal text-muted-foreground">(vous)</span>}
        </p>
        {showEmail && participant.email && (
          <a
            href={`mailto:${participant.email}`}
            className="inline-flex max-w-full items-center gap-1 truncate text-xs text-muted-foreground hover:text-primary"
          >
            <Mail className="h-3 w-3 shrink-0" />
            <span className="truncate">{participant.email}</span>
          </a>
        )}
      </div>
    </li>
  );
}

function Group({ title, people, currentMoodleUserId, showEmail }) {
  if (people.length === 0) return null;
  return (
    <section aria-label={title}>
      <h4 className="mt-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        {title}
        <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">{people.length}</Badge>
      </h4>
      <ul className="divide-y divide-border">
        {people.map((p) => (
          <ParticipantRow
            key={p.id}
            participant={p}
            isMe={currentMoodleUserId != null && p.moodleUserId === currentMoodleUserId}
            showEmail={showEmail}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * Liste des inscrits d'un cours, enseignants d'abord.
 * Étudiant : noms et photos seulement (le backend ne renvoie pas les emails).
 */
export default function ParticipantsList({ participants, currentMoodleUserId, isTeacher }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return q ? participants.filter((p) => normalize(p.fullname).includes(q)) : participants;
  }, [participants, query]);

  if (participants.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <Users className="h-8 w-8 text-muted-foreground/60" />
        <p className="text-sm font-medium text-foreground">Aucun participant à afficher</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {isTeacher
            ? "Synchronisez pour récupérer la liste des inscrits depuis Moodle."
            : "La liste n'a pas encore été synchronisée, ou Moodle ne la rend pas visible aux étudiants pour ce cours."}
        </p>
      </div>
    );
  }

  const teachers = filtered.filter((p) => p.role === "TEACHER");
  const others = filtered.filter((p) => p.role !== "TEACHER");

  return (
    <div className="space-y-3">
      {participants.length > SEARCH_FROM && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un participant"
            aria-label="Rechercher un participant"
            className="pl-9"
          />
        </div>
      )}
      {filtered.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">Personne ne correspond à « {query} ».</p>
      ) : (
        <>
          <Group title="Enseignants" people={teachers} currentMoodleUserId={currentMoodleUserId} showEmail={isTeacher} />
          <Group
            title={teachers.length ? "Étudiants" : "Participants"}
            people={others}
            currentMoodleUserId={currentMoodleUserId}
            showEmail={isTeacher}
          />
        </>
      )}
    </div>
  );
}
