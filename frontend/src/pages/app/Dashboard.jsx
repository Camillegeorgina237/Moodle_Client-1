import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Calender from "@/components/content/Calender";
import PageHeader from "@/components/layout/PageHeader";
import { Chronologie } from "@/components/content/Chronologie";
import apiClient from "@/client/apiClient";
import { formatEventsForCalendar } from "@/services/events.service";
import { ENDPOINTS } from "@/config/endpoints";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorText } from "@/utils/errors";
import { Skeleton } from "@/components/ui/skeleton";
import ResumeStrip from "@/components/reader/ResumeStrip";

export default function Dashboard() {
  const { t } = useTranslation();
  const [courses, setCourses] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editEvent, setEditEvent] = useState(null);

  useEffect(() => {
    loadDashboardData();
  }, []);

  async function loadDashboardData() {
    try {
      setLoading(true);
      setError(null);

      // 🔵 Appel 1: Récupérer tous les cours de l'utilisateur
      const coursesResponse = await apiClient.get(ENDPOINTS.courses.root);
      const fetchedCourses = coursesResponse.courses || [];
      setCourses(fetchedCourses);

      // 🟢 Appel 2: Récupérer tous les événements (y compris personnels, site et cours)
      const eventsResponse = await apiClient.get(ENDPOINTS.events.root);
      const fetchedEvents = eventsResponse.events || [];
      const formattedEvents = formatEventsForCalendar(fetchedEvents);

      const enrichedEvents = formattedEvents.map((event) => {
        const rawEvent = fetchedEvents.find((e) => e.id === event.id);
        const courseTitle = rawEvent?.course?.title || (event.courseId ? t("calendar.course") : null);
        return {
          ...event,
          courseName: courseTitle
        };
      });

      setEvents(enrichedEvents);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background" aria-busy="true">
        <PageHeader variant="banner" overlap={false} width="max-w-[1400px]" title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col xl:flex-row gap-6 xl:gap-8">
          <span className="sr-only">{t("dashboard.loading")}</span>
          <div className="w-full xl:w-[350px] shrink-0 space-y-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-6 w-48 mb-4" />
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
          </div>
          <div className="flex-1 rounded-2xl border border-border bg-card p-5">
            <Skeleton className="h-6 w-40 mb-5" />
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }).map((_, i) => <Skeleton key={i} className="h-12 sm:h-20 rounded-lg" />)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader variant="banner" overlap={false} width="max-w-[1400px]" title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">

        {error && (
          <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-card p-4 text-sm shadow-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">{t("dashboard.loadError")}</p>
              <p className="mt-0.5 text-muted-foreground">{errorText(error)}</p>
            </div>
            <Button size="sm" variant="outline" onClick={loadDashboardData}>{t("common.retry")}</Button>
          </div>
        )}

        <ResumeStrip />

        <div className="flex flex-col xl:flex-row gap-6 xl:gap-8 items-start">
          <div className="w-full xl:w-[350px] shrink-0 xl:sticky xl:top-24">
            <Chronologie events={events} onEventClick={setEditEvent} />
          </div>

          {/* Le calendrier a déjà sa propre carte : pas de second cadre autour */}
          <div className="flex-1 w-full min-w-0">
            <Calender
              events={events}
              courses={courses}
              onEventCreated={loadDashboardData}
              editEvent={editEvent}
              onEditEventClose={() => setEditEvent(null)}
              onEventClick={setEditEvent}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
