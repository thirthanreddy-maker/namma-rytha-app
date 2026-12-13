import { useState } from "react";
import { Flag, Heart, ImagePlus, MessageCircle, Play, Plus, Send, Sparkles, UserCheck, UserPlus, Video, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { trpc } from "@/lib/trpc";

type FeedFilter = "all" | "post" | "reel";
type PostType = "photo" | "reel" | "question" | "knowledge" | "success_story";
type Props = { onToast: (message: string) => void; currentUserId?: number };

function timeAgo(value: Date | string) {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

export default function CommunityWorkspace({ onToast, currentUserId }: Props) {
  const { t } = useTranslation(["community", "validation", "common"]);
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<PostType | "all">("all");
  const [composerOpen, setComposerOpen] = useState(false);
  const [postType, setPostType] = useState<PostType>("question");
  const [cropTag, setCropTag] = useState("Tomato");
  const [kind, setKind] = useState<"post" | "reel">("post");
  const [caption, setCaption] = useState("");
  const [mediaDataUrl, setMediaDataUrl] = useState("");
  const [mediaType, setMediaType] = useState<"image" | "video" | "none">("none");
  const [mediaName, setMediaName] = useState("");
  const [activeComments, setActiveComments] = useState<number | null>(null);
  const [commentText, setCommentText] = useState("");
  const [reportTargetId, setReportTargetId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState("");

  const utils = trpc.useUtils();
  const feedQuery = trpc.community.feed.useQuery(
    filter === "all" && categoryFilter === "all"
      ? undefined
      : { ...(filter !== "all" ? { kind: filter } : {}), postType: categoryFilter },
    { refetchOnWindowFocus: false },
  );
  const commentsQuery = trpc.community.comments.useQuery(
    { postId: activeComments ?? 0 },
    { enabled: activeComments !== null, refetchOnWindowFocus: false },
  );

  const createMutation = trpc.community.create.useMutation({
    onSuccess: async () => {
      await utils.community.feed.invalidate();
      setComposerOpen(false);
      setCaption("");
      setMediaDataUrl("");
      setMediaName("");
      setKind("post");
      setMediaType("none");
      onToast(t("community:community.publish"));
    },
    onError: (error) => onToast(error.message || t("validation:networkError")),
  });

  const likeMutation = trpc.community.like.useMutation({
    onSuccess: () => utils.community.feed.invalidate(),
    onError: (error) => onToast(error.message),
  });

  const followMutation = trpc.community.follow.useMutation({
    onSuccess: (res) => {
      onToast(res.following ? "Following farmer" : "Unfollowed farmer");
      void utils.community.feed.invalidate();
    },
    onError: (error) => onToast(error.message),
  });

  const reportMutation = trpc.community.report.useMutation({
    onSuccess: () => {
      setReportTargetId(null);
      setReportReason("");
      onToast("Post reported to moderators for review.");
      void utils.community.feed.invalidate();
    },
    onError: (error) => onToast(error.message),
  });

  const commentMutation = trpc.community.comment.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.community.feed.invalidate(), utils.community.comments.invalidate()]);
      setCommentText("");
    },
    onError: (error) => onToast(error.message || t("validation:networkError")),
  });

  const handleMedia = (file?: File) => {
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    const allowed = isVideo ? ["video/mp4", "video/webm", "video/quicktime"] : ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      onToast(t("validation:invalidImageType"));
      return;
    }
    if (file.size > 12_000_000) {
      onToast(t("validation:mediaTooLarge"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setMediaDataUrl(reader.result);
        setMediaName(file.name);
        setMediaType(isVideo ? "video" : "image");
        setKind(isVideo ? "reel" : "post");
        if (isVideo) setPostType("reel");
        else if (postType === "reel") setPostType("photo");
      }
    };
    reader.onerror = () => onToast(t("validation:readFileError"));
    reader.readAsDataURL(file);
  };

  const publish = () => {
    if (!caption.trim()) {
      onToast("Please write a question, tip, or caption before publishing.");
      return;
    }
    if (kind === "reel" && !mediaDataUrl) {
      onToast("Please upload a short video for reels.");
      return;
    }
    const resolvedMediaType = mediaDataUrl ? mediaType : "none";
    createMutation.mutate({
      kind,
      postType,
      cropTag: cropTag.trim() || undefined,
      mediaType: resolvedMediaType,
      ...(mediaDataUrl ? { mediaDataUrl } : {}),
      caption: caption.trim(),
    });
  };

  return (
    <div className="community-workspace">
      <section className="community-hero">
        <div>
          <span className="eyebrow">{t("community:community.heroEyebrow")}</span>
          <h2>{t("community:community.heroTitle")}</h2>
          <p>{t("community:community.heroSub")}</p>
        </div>
        <div className="community-hero-mark"><Sparkles size={26} /></div>
      </section>

      <div className="community-toolbar">
        <div className="community-tabs" role="tablist" aria-label={t("community:community.pageEyebrow")}>
          <button className={filter === "all" && categoryFilter === "all" ? "active" : ""} onClick={() => { setFilter("all"); setCategoryFilter("all"); }}>
            {t("community:community.forYou")}
          </button>
          <button className={categoryFilter === "question" ? "active" : ""} onClick={() => { setFilter("post"); setCategoryFilter("question"); }}>
            Questions
          </button>
          <button className={categoryFilter === "knowledge" ? "active" : ""} onClick={() => { setFilter("post"); setCategoryFilter("knowledge"); }}>
            Tips & Knowledge
          </button>
          <button className={categoryFilter === "success_story" ? "active" : ""} onClick={() => { setFilter("post"); setCategoryFilter("success_story"); }}>
            Success Stories
          </button>
          <button className={filter === "post" && categoryFilter === "all" ? "active" : ""} onClick={() => { setFilter("post"); setCategoryFilter("all"); }}>
            {t("community:community.photos")}
          </button>
          <button className={filter === "reel" ? "active" : ""} onClick={() => { setFilter("reel"); setCategoryFilter("all"); }}>
            <Play size={13} /> {t("community:community.reels")}
          </button>
        </div>
        <button className="primary-button community-create" onClick={() => setComposerOpen((open) => !open)}>
          <Plus size={16} /> {t("community:community.createStory")}
        </button>
      </div>

      {composerOpen && (
        <section className="panel community-composer">
          <div className="panel-title">
            <div>
              <span className="eyebrow">{t("community:community.composerEyebrow")}</span>
              <h3>{t("community:community.composerTitle")}</h3>
              <p>Ask a farming question, share crop knowledge, post field photos, or upload a reel.</p>
            </div>
            <button className="icon-button" onClick={() => setComposerOpen(false)} aria-label={t("common:close")}>
              <X size={17} />
            </button>
          </div>

          <div className="community-kind-toggle" style={{ flexWrap: "wrap", gap: 6 }}>
            <button type="button" className={postType === "question" ? "active" : ""} onClick={() => { setPostType("question"); setKind("post"); }}>Ask Question</button>
            <button type="button" className={postType === "knowledge" ? "active" : ""} onClick={() => { setPostType("knowledge"); setKind("post"); }}>Share Knowledge</button>
            <button type="button" className={postType === "success_story" ? "active" : ""} onClick={() => { setPostType("success_story"); setKind("post"); }}>Success Story</button>
            <button type="button" className={postType === "photo" ? "active" : ""} onClick={() => { setPostType("photo"); setKind("post"); }}><ImagePlus size={15} /> {t("community:community.photoPost")}</button>
            <button type="button" className={postType === "reel" ? "active" : ""} onClick={() => { setPostType("reel"); setKind("reel"); }}><Video size={15} /> {t("community:community.reelPost")}</button>
          </div>

          <label className="field-label" style={{ marginTop: 8 }}>
            <span>Related Crop Tag</span>
            <input type="text" value={cropTag} onChange={(e) => setCropTag(e.target.value)} placeholder="Tomato, Ragi, Chilli..." />
          </label>

          <label className="community-upload">
            <input
              type="file"
              accept={kind === "reel" ? "video/mp4,video/webm,video/quicktime" : "image/png,image/jpeg,image/webp"}
              onChange={(event) => handleMedia(event.target.files?.[0])}
            />
            <span className="community-upload-icon">{kind === "reel" ? <Video size={23} /> : <ImagePlus size={23} />}</span>
            <strong>{mediaName || (kind === "reel" ? t("community:community.chooseVideo") : "Optional Photo / Leaf Image")}</strong>
            <small>{kind === "reel" ? t("community:community.videoLimit") : "PNG, JPG or WebP (optional for questions & knowledge posts)"}</small>
          </label>

          {mediaDataUrl && (
            <div className="community-media-preview">
              {mediaType === "video" ? <video src={mediaDataUrl} controls playsInline /> : <img src={mediaDataUrl} alt="" />}
            </div>
          )}

          <label className="community-caption">
            {t("community:community.caption")}
            <textarea
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={1200}
              placeholder={kind === "reel" ? t("community:community.captionPlaceholderReel") : "Describe your crop question, observation, or harvest tip..."}
            />
            <small>{caption.length}/1200</small>
          </label>

          <button className="primary-button full-width" onClick={publish} disabled={createMutation.isPending || !caption.trim()}>
            {createMutation.isPending ? t("community:community.publishing") : t("community:community.publish")} <Send size={15} />
          </button>
        </section>
      )}

      {feedQuery.isLoading ? (
        <div className="community-empty"><Sparkles size={20} /><strong>{t("community:community.loadingStories")}</strong></div>
      ) : feedQuery.data?.length ? (
        <div className="community-feed">
          {feedQuery.data.map((item) => {
            const extra = item as typeof item & { postType?: string; cropTag?: string | null; followingAuthor?: boolean };
            const isOwn = currentUserId !== undefined && item.userId === currentUserId;
            return (
              <article className={`community-card ${item.kind === "reel" ? "reel-card" : ""}`} key={item.id}>
                <div className="community-card-head">
                  <div className="community-author-avatar">
                    {item.authorAvatarUrl ? <img src={item.authorAvatarUrl} alt="" /> : item.authorName.slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ flex: 1 }}>
                    <strong>{item.authorName}</strong>
                    <small>
                      {extra.postType ? extra.postType.replace("_", " ").toUpperCase() : item.kind}
                      {extra.cropTag ? ` · #${extra.cropTag}` : ""} · {timeAgo(item.createdAt)}
                    </small>
                  </div>
                  {!isOwn && (
                    <button
                      type="button"
                      className="ghost-btn small-btn"
                      onClick={() => followMutation.mutate({ targetUserId: item.userId })}
                    >
                      {extra.followingAuthor ? <><UserCheck size={13} /> Following</> : <><UserPlus size={13} /> Follow</>}
                    </button>
                  )}
                  <button
                    type="button"
                    className="community-more"
                    title="Report post"
                    aria-label="Report post"
                    onClick={() => setReportTargetId(reportTargetId === item.id ? null : item.id)}
                  >
                    <Flag size={14} />
                  </button>
                </div>

                {reportTargetId === item.id && (
                  <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                    <input
                      type="text"
                      style={{ flex: 1 }}
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Reason to report (spam, misinformation, unsafe pesticide)..."
                    />
                    <button
                      type="button"
                      className="primary-btn small-btn"
                      disabled={reportReason.trim().length < 4}
                      onClick={() => reportMutation.mutate({ postId: item.id, reason: reportReason.trim() })}
                    >
                      Submit Report
                    </button>
                  </div>
                )}

                {item.mediaType === "video" && item.mediaUrl && (
                  <div className="community-media">
                    <video src={item.mediaUrl} controls playsInline loop />
                    <span className="reel-badge"><Play size={12} /> REEL</span>
                  </div>
                )}
                {item.mediaType === "image" && item.mediaUrl && (
                  <div className="community-media">
                    <img src={item.mediaUrl} alt={item.caption || ""} />
                  </div>
                )}

                {item.caption && (
                  <p className="community-caption-text">
                    <strong>{item.authorName}</strong> {item.caption}
                  </p>
                )}

                <div className="community-card-actions">
                  <button className={item.likedByMe ? "liked" : ""} onClick={() => likeMutation.mutate({ postId: item.id })} aria-label={t("common:actions")}>
                    <Heart size={19} fill={item.likedByMe ? "currentColor" : "none"} />
                  </button>
                  <button onClick={() => setActiveComments(activeComments === item.id ? null : item.id)} aria-label={t("common:actions")}>
                    <MessageCircle size={19} />
                  </button>
                  <span>{t("community:community.likesComments", { likes: item.likeCount, comments: item.commentCount })}</span>
                </div>

                {activeComments === item.id && (
                  <div className="community-comments">
                    {commentsQuery.isLoading ? (
                      <small>{t("community:community.loadingComments")}</small>
                    ) : commentsQuery.data?.length ? (
                      commentsQuery.data.map((comment) => (
                        <div className="community-comment" key={comment.id}>
                          <strong>{comment.authorName || t("common:farmer")}</strong>
                          <span>{comment.body}</span>
                        </div>
                      ))
                    ) : (
                      <small>{t("community:community.firstComment")}</small>
                    )}
                    <div className="community-comment-form">
                      <input
                        value={commentText}
                        onChange={(event) => setCommentText(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && commentText.trim()) commentMutation.mutate({ postId: item.id, body: commentText.trim() });
                        }}
                        placeholder={t("community:community.addComment")}
                        maxLength={500}
                      />
                      <button
                        onClick={() => commentText.trim() && commentMutation.mutate({ postId: item.id, body: commentText.trim() })}
                        disabled={commentMutation.isPending || !commentText.trim()}
                        aria-label={t("common:submit")}
                      >
                        <Send size={15} />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="community-empty">
          <ImagePlus size={24} />
          <strong>{t("community:community.emptyTitle")}</strong>
          <span>{t("community:community.emptySub")}</span>
          <button className="secondary-button" onClick={() => setComposerOpen(true)}>{t("community:community.createFirst")}</button>
        </div>
      )}
    </div>
  );
}

export type { Props as CommunityWorkspaceProps };
