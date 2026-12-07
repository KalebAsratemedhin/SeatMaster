"use client";

import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useSelector } from "react-redux";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  useGetEventQuery,
  useDeleteEventMutation,
  useGetEventInvitesQuery,
  useGetMyInvitationsQuery,
  useGetEventSeatingQuery,
  useCreateEventTableMutation,
  useDeleteEventTableMutation,
  useUpdateEventTableMutation,
} from "@/lib/api/eventsApi";
import { useListCommentsQuery, useCreateCommentMutation, type EventCommentResponse } from "@/lib/api/commentsApi";
import {
  useListThreadsQuery,
  useLazyGetOrCreateThreadQuery,
  useListMessagesQuery,
  type EventChatMessageResponse,
} from "@/lib/api/chatApi";
import { useChatWebSocket } from "@/lib/hooks/useChatWebSocket";
import type { RootState } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Pencil, Trash2, MapPin, Calendar, Clock, Table2, Plus, Loader2, MessageSquare, Send, ArrowLeft, Reply, Eye, Check, Share2 } from "lucide-react";
import { SeatingChartFloor } from "@/components/events/seating-chart-floor";
import { EventGuestList } from "@/components/events/event-guest-list";
import { InviteGuestsDialog } from "@/components/events/invite-guests-dialog";
import {
  EventCardPreview,
  LatestReplies,
  RepliesSummary,
  WhenWhereCard,
  eventCountdown,
} from "@/components/events/event-organizer-overview";
import { InviteDeliveryIssues } from "@/components/events/invite-delivery-issues";
import { EventSetupChecklist } from "@/components/events/event-setup-checklist";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getInitialsFromName } from "@/lib/user-display";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatEventDateLong, formatEventTimeRange } from "@/lib/eventDateTime";


export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const user = useSelector((state: RootState) => state.auth.user);
  const token = useSelector((state: RootState) => state.auth.token);

  const { data: event, isLoading, error } = useGetEventQuery(id, {
    skip: !id,
  });
  const [deleteEvent, { isLoading: isDeleting }] = useDeleteEventMutation();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteTableDialogOpen, setDeleteTableDialogOpen] = useState(false);
  const [tableToDeleteId, setTableToDeleteId] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  type TabId = "comments" | "chats" | "seating" | "invites";
  const [activeTab, setActiveTab] = useState<TabId>("invites");
  const [inviteOpen, setInviteOpen] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  const eventReady = Boolean(event);
  const isOwner = Boolean(user && event && event.owner_id === user.id);

  // Guests / public visitors land on the invitation card first; this page is for organizers.
  useEffect(() => {
    if (!eventReady || !event) return;
    if (isOwner) return;
    router.replace(`/invite/${id}`);
  }, [eventReady, event, isOwner, id, router]);

  const { data: invitesData } = useGetEventInvitesQuery(
    { eventId: id, limit: 500, offset: 0 },
    { skip: !id || !isOwner || !token }
  );
  const { data: myInvitationsData } = useGetMyInvitationsQuery(
    { limit: 100, offset: 0 },
    { skip: !token || !eventReady || isOwner }
  );
  const isInvitedGuest = Boolean(
    myInvitationsData?.items?.some((inv) => inv.event.id === id)
  );
  const invites = invitesData?.items ?? [];
  const invitesTotal = invitesData?.total ?? invites.length;
  const { data: seating = [] } = useGetEventSeatingQuery(id, {
    skip: !id || !token,
  });
  const [createTable, { isLoading: isCreatingTable }] = useCreateEventTableMutation();
  const [deleteTable, { isLoading: isDeletingTable }] = useDeleteEventTableMutation();
  const [updateEventTable] = useUpdateEventTableMutation();
  const [newTableCapacity, setNewTableCapacity] = useState(6);
  const [newTableShape, setNewTableShape] = useState<"round" | "rectangular" | "grid">("round");
  const [newTableRows, setNewTableRows] = useState(2);
  const [newTableColumns, setNewTableColumns] = useState(3);

  const seatIdToLabel = (() => {
    const m: Record<string, string> = {};
    for (const t of seating) {
      for (const s of t.seats) {
        m[s.id] = `${t.name} - Seat ${s.label}`;
      }
    }
    return m;
  })();

  // Comments (public)
  const { data: commentsData } = useListCommentsQuery(
    { eventId: id, limit: 50, offset: 0 },
    { skip: !id }
  );
  const [createComment, { isLoading: isPostingComment }] = useCreateCommentMutation();
  const [commentBody, setCommentBody] = useState("");
  const [replyingToId, setReplyingToId] = useState<string | null>(null);

  type CommentNode = { comment: EventCommentResponse; replies: CommentNode[] };
  const commentTree = useMemo(() => {
    const items = commentsData?.items ?? [];
    const byParent = new Map<string | null, EventCommentResponse[]>();
    byParent.set(null, []);
    for (const c of items) {
      const key = c.parent_id ?? null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(c);
    }
    const build = (parentKey: string | null): CommentNode[] =>
      (byParent.get(parentKey) ?? [])
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        .map((c) => ({ comment: c, replies: build(c.id) }));
    return build(null);
  }, [commentsData?.items]);

  // Chat (private 1:1): owner lists threads; invited guest opens their own thread only
  const { data: chatThreads = [] } = useListThreadsQuery(id, {
    skip: !id || !token || !eventReady || !isOwner,
  });
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  // Phones show the guest list OR the conversation (side-by-side from md up).
  const [mobileChatListOpen, setMobileChatListOpen] = useState(true);
  const [getOrCreateThread, { data: currentThread }] = useLazyGetOrCreateThreadQuery();
  const threadIdForApi = currentThread?.id ?? selectedThreadId;
  const CHAT_PAGE_SIZE = 100;
  const [chatOffset, setChatOffset] = useState(0);
  const { data: messagesData } = useListMessagesQuery(
    {
      eventId: id,
      threadId: threadIdForApi ?? "",
      limit: CHAT_PAGE_SIZE,
      offset: chatOffset,
    },
    { skip: !id || !threadIdForApi || !token }
  );

  // Reset / jump to the latest window when switching threads
  useEffect(() => {
    setChatOffset(0);
  }, [threadIdForApi]);

  useEffect(() => {
    if (!messagesData || chatOffset !== 0) return;
    const total = messagesData.total ?? 0;
    if (total > CHAT_PAGE_SIZE) {
      setChatOffset(total - CHAT_PAGE_SIZE);
    }
  }, [messagesData, chatOffset]);

  const { messages: wsMessages, connected, sendMessage } = useChatWebSocket(
    threadIdForApi,
    token
  );
  const allMessages = useMemo(() => {
    const restMessages = (messagesData?.items ?? []) as EventChatMessageResponse[];
    const seen = new Set(restMessages.map((m) => m.id));
    const fromWs = wsMessages.filter((m) => !seen.has(m.id));
    return [...restMessages, ...fromWs].sort((a, b) => {
      const ta = Date.parse(a.created_at) || 0;
      const tb = Date.parse(b.created_at) || 0;
      if (ta !== tb) return ta - tb;
      return a.id.localeCompare(b.id);
    });
  }, [messagesData?.items, wsMessages]);
  const [chatInput, setChatInput] = useState("");
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Guest: open thread only after event role is known and invite is confirmed
  useEffect(() => {
    if (!id || !token || !eventReady || isOwner || !isInvitedGuest) return;
    getOrCreateThread({ eventId: id });
  }, [id, token, eventReady, isOwner, isInvitedGuest, getOrCreateThread]);

  // Owner: select first guest thread when list loads
  useEffect(() => {
    if (!isOwner || selectedThreadId || chatThreads.length === 0) return;
    setSelectedThreadId(chatThreads[0].id);
  }, [isOwner, selectedThreadId, chatThreads]);

  const activeChatPeerName = isOwner
    ? (chatThreads.find((t) => t.id === selectedThreadId) ?? currentThread)?.guest_name ?? "Guest"
    : "Organizer";

  const handlePostComment = (e: React.FormEvent, parentId?: string | null) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    createComment({ eventId: id, body: commentBody.trim(), parentId: parentId ?? null })
      .unwrap()
      .then(() => {
        setCommentBody("");
        setReplyingToId(null);
      })
      .catch(() => {});
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendMessage(chatInput.trim());
    setChatInput("");
  };

  const handleConfirmDelete = () => {
    deleteEvent(id)
      .unwrap()
      .then(() => {
        setDeleteDialogOpen(false);
        router.push("/events/discover?mine=1");
      })
      .catch(() => {});
  };

  if (isLoading || (!event && !error)) {
    return (
      <div className="container max-w-3xl mx-auto px-3 sm:px-5 lg:px-2 py-8">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="container max-w-3xl mx-auto px-3 sm:px-5 lg:px-2 py-8">
        <p className="text-destructive">
          Event not found or you don&apos;t have access.
        </p>
        <Button variant="outline" asChild className="mt-4">
          <Link href={token ? "/events/discover" : "/discover"}>
            Back to Events
          </Link>
        </Button>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="container max-w-3xl mx-auto px-3 sm:px-5 lg:px-2 py-16 flex flex-col items-center gap-3">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Opening invitation…</p>
      </div>
    );
  }

  const countdown = eventCountdown(event.event_date);
  const invitePath = `/invite/${id}`;
  const handleShare = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(`${window.location.origin}${invitePath}`);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  const tabs: { id: TabId; label: string; count?: string | number }[] = [
    { id: "invites", label: "Guests", count: invitesTotal },
    { id: "seating", label: "Seating", count: seating.length ? `${seating.length} ${seating.length === 1 ? "table" : "tables"}` : undefined },
    { id: "comments", label: "Comments", count: commentsData?.total || undefined },
    { id: "chats", label: "Messages", count: chatThreads.length || undefined },
  ];

  const iconBtn =
    "flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:text-[var(--brand-navy)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white";

  return (
    <div className="text-foreground">
      <div className="mx-auto w-full max-w-7xl pb-10">
        <nav className="flex min-w-0 items-center gap-2 text-[13px] text-slate-500">
          <Link href="/events/discover" className="transition-colors hover:text-[var(--brand-navy)] dark:hover:text-white">
            Events
          </Link>
          <span aria-hidden>/</span>
          <Link href="/events/discover?mine=1" className="transition-colors hover:text-[var(--brand-navy)] dark:hover:text-white">
            My events
          </Link>
          <span aria-hidden>/</span>
          <span className="truncate font-medium text-[var(--brand-navy)] dark:text-white">{event.name}</span>
        </nav>

        {/* Header: the card, the essentials, the replies */}
        <section className="mt-6 grid gap-x-9 gap-y-8 md:grid-cols-[148px_minmax(0,1fr)] lg:grid-cols-[160px_minmax(0,1fr)_320px]">
          <div className="group/card relative hidden self-start md:block">
            <EventCardPreview event={event} />
            {/* Card actions drop in on hover (or keyboard focus). */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-stretch gap-1.5 px-3 pt-3 opacity-0 transition-all duration-200 -translate-y-2 group-hover/card:pointer-events-auto group-hover/card:translate-y-0 group-hover/card:opacity-100 group-focus-within/card:pointer-events-auto group-focus-within/card:translate-y-0 group-focus-within/card:opacity-100">
              <Link
                href={invitePath}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white/95 text-[13px] font-semibold text-[var(--brand-navy)] shadow-md ring-1 ring-black/5 backdrop-blur transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-amber)]"
              >
                <Eye className="size-3.5" />
                Preview
              </Link>
              <Link
                href={`/events/${event.id}/invitation-card`}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-navy)]/95 text-[13px] font-semibold text-white shadow-md backdrop-blur transition-colors hover:bg-[var(--brand-navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-amber)]"
              >
                <Pencil className="size-3.5" />
                Edit
              </Link>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 pt-1.5 text-[11px]">
              {event.event_type && (
                <span className="font-semibold uppercase tracking-[0.18em] text-[var(--brand-amber)]">{event.event_type}</span>
              )}
              <span
                className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                  event.visibility === "private"
                    ? "bg-primary/10 text-primary"
                    : "bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]"
                }`}
              >
                {event.visibility}
              </span>
              {countdown && (
                <span className="rounded-full bg-[var(--brand-amber-light)] px-2 py-0.5 font-semibold text-[var(--brand-amber)]">
                  {countdown}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" onClick={handleShare} title={shareCopied ? "Link copied" : "Copy invite link"} aria-label={shareCopied ? "Invite link copied" : "Copy invite link"} className={iconBtn}>
                {shareCopied ? <Check className="size-4 text-emerald-600" /> : <Share2 className="size-4" />}
              </button>
              <Link href={`/events/${event.id}/edit`} title="Edit details" aria-label="Edit event details" className={iconBtn}>
                <Pencil className="size-4" />
              </Link>
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={isDeleting}
                title="Delete event"
                aria-label="Delete event"
                className={`${iconBtn} hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:border-red-900 dark:hover:bg-red-950`}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            </div>
            <h1 className="mt-2.5 font-display text-3xl font-semibold leading-tight tracking-tight text-[var(--brand-navy)] dark:text-white md:text-[2.4rem]">
              {event.name}
            </h1>
            <div className="mt-3.5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-slate-300">
              <span className="inline-flex items-center gap-2">
                <Calendar className="size-4 text-slate-400" />
                {formatEventDateLong(event.event_date)}
              </span>
              {event.start_time && (
                <span className="inline-flex items-center gap-2">
                  <Clock className="size-4 text-slate-400" />
                  {formatEventTimeRange(event.start_time, event.end_time)}
                </span>
              )}
              {event.location && (
                <span className="inline-flex items-center gap-2">
                  <MapPin className="size-4 text-slate-400" />
                  {event.location}
                </span>
              )}
            </div>
            {event.message ? (
              <p className="mt-4 max-w-2xl whitespace-pre-wrap leading-relaxed text-slate-600 dark:text-slate-400">
                {event.message}
              </p>
            ) : null}
          </div>

          <div className="md:col-span-2 lg:col-span-1">
            <RepliesSummary invites={invites} invitesTotal={invitesTotal} seating={seating} />
          </div>
        </section>

        <div className="mt-8 empty:hidden">
          <EventSetupChecklist
            event={event}
            invitesTotal={invitesTotal}
            tablesCount={seating.length}
            onInvite={() => setInviteOpen(true)}
            onOpenSeating={() => {
              setActiveTab("seating");
              requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
            }}
          />
        </div>

        <div className="mt-8 empty:hidden">
          <InviteDeliveryIssues eventId={id} />
        </div>

        {/* Tabs */}
        <div ref={tabsRef} className="mt-8 flex scroll-mt-4 gap-7 overflow-x-auto border-b border-slate-200 dark:border-slate-800" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 text-[15px] font-semibold transition-colors ${
                activeTab === t.id
                  ? "border-[var(--brand-navy)] text-[var(--brand-navy)] dark:border-white dark:text-white"
                  : "border-transparent text-slate-500 hover:text-[var(--brand-navy)] dark:hover:text-white"
              }`}
            >
              {t.label}
              {t.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums ${
                    activeTab === t.id
                      ? "bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className={`mt-6 grid items-start gap-8 ${activeTab === "seating" ? "" : "lg:grid-cols-[minmax(0,1fr)_320px]"}`}>
          <div className="min-w-0">
            {activeTab === "invites" && (
              <EventGuestList
                invites={invites}
                seatIdToLabel={seatIdToLabel}
                eventName={event.name}
                onInvite={() => setInviteOpen(true)}
                onOpenSeating={() => setActiveTab("seating")}
              />
            )}
            {activeTab !== "invites" && (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
                {activeTab === "comments" && (
            <section className="rounded-none border-0 overflow-visible bg-transparent backdrop-blur-none">
              <div className="px-6 py-5 border-b border-slate-200/80 dark:border-slate-700/80">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="size-5 text-[var(--primary)]" />
                  Comments
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Public comments visible to everyone with access to this event.
                </p>
              </div>
              <div className="p-4 sm:p-6 space-y-4">
                {token && (
                  <form onSubmit={(e) => handlePostComment(e)} className="flex gap-2 sm:gap-3">
                    <Input
                      placeholder="Write a comment..."
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      className="flex-1 rounded-xl"
                      maxLength={2000}
                    />
                    <Button
                      type="submit"
                      disabled={isPostingComment || !commentBody.trim()}
                      className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl shrink-0"
                    >
                      {isPostingComment ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                      Post
                    </Button>
                  </form>
                )}
                <div className="space-y-3">
                  {commentTree.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4">No comments yet.</p>
                  ) : (
                    (function renderCommentNodes(nodes: CommentNode[], depth: number) {
                      return nodes.map((node) => (
                        <div key={node.comment.id} className={depth > 0 ? "ml-3 sm:ml-6 mt-2 border-l-2 border-slate-200/60 dark:border-slate-600 pl-3 sm:pl-4" : ""}>
                          <div className="flex gap-3 rounded-xl border border-slate-200/60 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/30 p-4">
                            <Avatar className="size-9 shrink-0 border border-slate-200/60 dark:border-slate-600">
                              <AvatarFallback className="bg-[var(--primary)]/10 text-[var(--primary)] text-xs font-medium">
                                {getInitialsFromName(node.comment.author)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-900 dark:text-white">{node.comment.author}</p>
                              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 whitespace-pre-wrap">{node.comment.body}</p>
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                <p className="text-xs text-muted-foreground">
                                  {new Date(node.comment.created_at).toLocaleString()}
                                </p>
                                {token && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs text-[var(--primary)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 -ml-1"
                                    onClick={() => { setReplyingToId(node.comment.id); setCommentBody(""); }}
                                  >
                                    <Reply className="size-3.5 mr-1" />
                                    Reply
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                          {replyingToId === node.comment.id && token && (
                            <form onSubmit={(e) => handlePostComment(e, node.comment.id)} className="mt-2 flex flex-wrap gap-2 sm:ml-12">
                              <Input
                                placeholder="Write a reply..."
                                value={commentBody}
                                onChange={(e) => setCommentBody(e.target.value)}
                                className="flex-1 rounded-lg text-sm"
                                maxLength={2000}
                                autoFocus
                              />
                              <Button type="submit" disabled={isPostingComment || !commentBody.trim()} size="sm" className="rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">
                                {isPostingComment ? <Loader2 className="size-4 animate-spin" /> : "Reply"}
                              </Button>
                              <Button type="button" variant="ghost" size="sm" onClick={() => { setReplyingToId(null); setCommentBody(""); }}>Cancel</Button>
                            </form>
                          )}
                          {node.replies.length > 0 && renderCommentNodes(node.replies, depth + 1)}
                        </div>
                      ));
                    })(commentTree, 0)
                  )}
                </div>
              </div>
            </section>
                )}
                {activeTab === "chats" && token && (isOwner || currentThread) && (
                  <section className="flex h-[min(520px,70vh)] min-h-[360px]">
                    {/* Conversation list (owner) */}
                    {isOwner && (
                      <aside className={`${mobileChatListOpen ? "flex" : "hidden"} w-full md:flex md:w-[260px] shrink-0 md:border-r border-slate-200/80 dark:border-slate-700/80 flex-col bg-slate-50/80 dark:bg-slate-900/40`}>
                        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/80">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">Guests</p>
                        </div>
                        <div className="flex-1 overflow-y-auto">
                          {chatThreads.length === 0 ? (
                            <p className="px-4 py-6 text-sm text-muted-foreground">No conversations yet.</p>
                          ) : (
                            chatThreads.map((t) => {
                              const active = selectedThreadId === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedThreadId(t.id);
                                    setMobileChatListOpen(false);
                                  }}
                                  className={`flex w-full items-center gap-3 px-3 py-3 text-left transition-colors border-l-2 ${
                                    active
                                      ? "border-primary bg-primary/10 dark:bg-primary/15"
                                      : "border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/50"
                                  }`}
                                >
                                  <Avatar className="size-10 shrink-0 border border-slate-200/70 dark:border-slate-600">
                                    <AvatarFallback className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold">
                                      {getInitialsFromName(t.guest_name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                    {t.guest_name}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </aside>
                    )}

                    {/* Message pane */}
                    <div
                      className={`${isOwner && mobileChatListOpen ? "hidden md:flex" : "flex"} flex-1 min-w-0 flex-col bg-white/60 dark:bg-slate-900/20`}
                    >
                      {threadIdForApi ? (
                        <>
                          <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/80 shrink-0">
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => setMobileChatListOpen(true)}
                                className="-ml-1 flex size-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800"
                                aria-label="Back to conversations"
                              >
                                <ArrowLeft className="size-4" />
                              </button>
                            )}
                            <Avatar className="size-9 shrink-0 border border-slate-200/70 dark:border-slate-600">
                              <AvatarFallback className="bg-slate-200 dark:bg-slate-700 text-xs font-semibold">
                                {getInitialsFromName(activeChatPeerName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {activeChatPeerName}
                              </p>
                              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                                <span
                                  className={`size-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`}
                                />
                                {connected ? "Online" : "Connecting…"}
                              </p>
                            </div>
                          </header>

                          <div
                            ref={chatScrollRef}
                            className="flex-1 overflow-y-auto px-4 py-4 flex flex-col-reverse"
                          >
                            {/* col-reverse anchors the thread to the composer; list stays oldest→newest */}
                            <div className="flex flex-col gap-3">
                              {allMessages.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-10">
                                  No messages yet.
                                </p>
                              ) : (
                                allMessages.map((m) => {
                                  const isMe = m.sender_id === user?.id;
                                  return (
                                    <div
                                      key={m.id}
                                      className={`flex gap-2 ${isMe ? "flex-row-reverse" : "flex-row"}`}
                                    >
                                      {!isMe && (
                                        <Avatar className="size-8 shrink-0 border border-slate-200/60 dark:border-slate-600 self-end">
                                          <AvatarFallback className="bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                                            {getInitialsFromName(activeChatPeerName)}
                                          </AvatarFallback>
                                        </Avatar>
                                      )}
                                      <div
                                        className={`flex flex-col max-w-[75%] ${isMe ? "items-end" : "items-start"}`}
                                      >
                                        <div
                                          className={`rounded-2xl px-3.5 py-2 text-sm ${
                                            isMe
                                              ? "bg-primary text-primary-foreground rounded-br-md"
                                              : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-md"
                                          }`}
                                        >
                                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                        </div>
                                        <span className="text-[10px] text-muted-foreground mt-1 px-1">
                                          {new Date(m.created_at).toLocaleTimeString([], {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                          })}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <form
                            onSubmit={handleSendChat}
                            className="shrink-0 flex items-center gap-2 px-3 py-3 border-t border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/50"
                          >
                            <Input
                              placeholder="Message…"
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                              className="flex-1 rounded-full h-10"
                              maxLength={2000}
                            />
                            <Button
                              type="submit"
                              size="icon"
                              disabled={!chatInput.trim() || !connected}
                              className="rounded-full size-10 shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
                              aria-label="Send"
                            >
                              <Send className="size-4" />
                            </Button>
                          </form>
                        </>
                      ) : (
                        <div className="flex-1 flex items-center justify-center px-6">
                          <p className="text-sm text-muted-foreground text-center">
                            {isOwner ? "Select a guest to open the chat." : "Opening chat…"}
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                )}
                {activeTab === "seating" && token && (
                  isOwner ? (
                  <div className="rounded-none border-0 overflow-visible bg-transparent backdrop-blur-none">
                <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800">
                  <h2 className="text-lg font-semibold text-[var(--brand-navy)] dark:text-white flex items-center gap-2">
                    <Table2 className="size-5 text-[var(--primary)]" />
                    Seating Arrangement
                  </h2>
                  <p className="text-slate-500 text-sm mt-0.5">
                    Add tables or sitting areas below; guests can pick a seat when they RSVP.
                  </p>
                </div>
                <div className="p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-end gap-4 mb-6">
                    <form
                      className="flex flex-wrap items-end gap-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const body =
                          newTableShape === "grid"
                            ? { shape: "grid" as const, rows: newTableRows, columns: newTableColumns }
                            : { shape: newTableShape, capacity: newTableCapacity };
                        createTable({ eventId: id, body })
                          .unwrap()
                          .then(() => {
                            setNewTableCapacity(6);
                            setNewTableShape("round");
                            setNewTableRows(2);
                            setNewTableColumns(3);
                          })
                          .catch(() => {});
                      }}
                    >
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Arrangement</Label>
                        <Select
                          value={newTableShape}
                          onValueChange={(v) =>
                            setNewTableShape(v as "round" | "rectangular" | "grid")
                          }
                        >
                          <SelectTrigger className="w-36 rounded-lg h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="round">Round</SelectItem>
                            <SelectItem value="rectangular">Rectangular</SelectItem>
                            <SelectItem value="grid">Sitting area (grid)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {newTableShape === "grid" ? (
                        <>
                          <div className="space-y-1">
                            <Label className="text-xs font-medium">Rows</Label>
                            <Input
                              type="number"
                              min={1}
                              max={100}
                              value={newTableRows}
                              onChange={(e) =>
                                setNewTableRows(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 1)))
                              }
                              className="w-16 rounded-lg h-9"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-medium">Columns</Label>
                            <Input
                              type="number"
                              min={1}
                              max={100}
                              value={newTableColumns}
                              onChange={(e) =>
                                setNewTableColumns(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 1)))
                              }
                              className="w-16 rounded-lg h-9"
                            />
                          </div>
                          <span className="text-xs text-[#617589] self-center">
                            {newTableRows * newTableColumns} seats
                          </span>
                        </>
                      ) : (
                        <div className="space-y-1">
                          <Label className="text-xs font-medium">Capacity</Label>
                          <Input
                            type="number"
                            min={1}
                            max={50}
                            value={newTableCapacity}
                            onChange={(e) =>
                              setNewTableCapacity(parseInt(e.target.value, 10) || 6)
                            }
                            className="w-20 rounded-lg h-9"
                          />
                        </div>
                      )}
                      <Button
                        type="submit"
                        disabled={
                          isCreatingTable ||
                          (newTableShape === "grid" &&
                            (newTableRows < 1 || newTableColumns < 1 ||
                              newTableRows > 100 || newTableColumns > 100))
                        }
                        className="bg-primary text-primary-foreground hover:bg-primary/90 h-9 rounded-lg font-bold text-sm"
                      >
                        {isCreatingTable ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Plus className="size-4" />
                        )}
                        Add Table
                      </Button>
                    </form>
                  </div>
                  {seating.length > 0 ? (
                    <SeatingChartFloor
                      tables={seating}
                      showDelete
                      onDeleteTable={(tableId) => {
                        setTableToDeleteId(tableId);
                        setDeleteTableDialogOpen(true);
                      }}
                      onPositionChange={(tableId, x, y) => {
                        updateEventTable({
                          eventId: id,
                          tableId,
                          body: { position_x: x, position_y: y },
                        }).catch(() => {});
                      }}
                      onDuplicateTable={(source) => {
                        const shape = (source.shape || "round").toLowerCase() as
                          | "round"
                          | "rectangular"
                          | "grid";
                        const body =
                          shape === "grid"
                            ? {
                                shape: "grid" as const,
                                rows: source.rows || 2,
                                columns: source.columns || 3,
                              }
                            : {
                                shape,
                                capacity: source.capacity || 6,
                              };
                        const offsetX = Math.min(92, (source.position_x ?? 40) + 8);
                        const offsetY = Math.min(90, (source.position_y ?? 40) + 8);
                        createTable({ eventId: id, body })
                          .unwrap()
                          .then((created) =>
                            updateEventTable({
                              eventId: id,
                              tableId: created.id,
                              body: { position_x: offsetX, position_y: offsetY },
                            }).unwrap()
                          )
                          .catch(() => {});
                      }}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground py-6">No tables yet. Add one above to build your seating chart.</p>
                  )}
                </div>
              </div>
                  ) : (
                  <div className="px-6 py-8">
                    <p className="text-sm text-muted-foreground mb-4">View the seating chart when you RSVP to choose your seat.</p>
                    {seating.length > 0 ? (
                      <SeatingChartFloor tables={seating} showDelete={false} />
                    ) : (
                      <p className="text-sm text-muted-foreground">No seating arrangement for this event yet.</p>
                    )}
                  </div>
                  )
                )}
              </div>
            )}
          </div>

          {activeTab !== "seating" && (
            <aside className="space-y-4 lg:sticky lg:top-4">
              <WhenWhereCard event={event} />
              <LatestReplies invites={invites} />
            </aside>
          )}
        </div>
      </div>

      <InviteGuestsDialog eventId={id} invites={invites} open={inviteOpen} onOpenChange={setInviteOpen} />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete event?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete &quot;{event.name}&quot; and cannot be undone. All guest invitations and data for this event will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteTableDialogOpen} onOpenChange={(open) => { setDeleteTableDialogOpen(open); if (!open) setTableToDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete table or sitting area?</AlertDialogTitle>
            <AlertDialogDescription>
              Seat assignments for this table or sitting area will be cleared. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingTable}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingTable || tableToDeleteId == null}
              onClick={() => {
                if (tableToDeleteId != null) {
                  deleteTable({ eventId: id, tableId: tableToDeleteId })
                    .then(() => { setDeleteTableDialogOpen(false); setTableToDeleteId(null); })
                    .catch(() => {});
                }
              }}
            >
              {isDeletingTable ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
