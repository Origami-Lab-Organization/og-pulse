import { cn } from "@/lib/utils";
import { Notification } from "@/hooks/useNotifications";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Archive,
  Trash2,
  Clock,
  UserSearch,
  ArchiveX,
  FileText,
  FolderKanban,
  Bell,
  BellRing,
  RotateCcw
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { ConfirmarAcao } from "@/components/ui/confirmar-acao";

const categoryIcon: Record<
  string,
  { bg: string; text: string; icon: React.ElementType }
> = {
  timesheet: {
    bg: "bg-amber-100 dark:bg-amber-900/30",
    text: "text-amber-600 dark:text-amber-400",
    icon: Clock
  },
  candidatos: {
    bg: "bg-purple-100 dark:bg-purple-900/30",
    text: "text-purple-600 dark:text-purple-400",
    icon: UserSearch
  },
  budget: {
    bg: "bg-orange-100 dark:bg-orange-900/30",
    text: "text-orange-600 dark:text-orange-400",
    icon: FileText
  },
  projeto: {
    bg: "bg-blue-100 dark:bg-blue-900/30",
    text: "text-blue-600 dark:text-blue-400",
    icon: FolderKanban
  },
  documento: {
    bg: "bg-sky-100 dark:bg-sky-900/30",
    text: "text-sky-600 dark:text-sky-400",
    icon: FileText
  },
  system: {
    bg: "bg-muted",
    text: "text-muted-foreground",
    icon: Bell
  },
  lembrete: {
    bg: "bg-warning-subtle",
    text: "text-warning-emphasis",
    icon: BellRing
  }
};

function formatTime(dateStr: string): string {
  const date = parseISO(dateStr);
  if (isToday(date)) return `Hoje, ${format(date, "HH:mm")}`;
  if (isYesterday(date)) return `Ontem, ${format(date, "HH:mm")}`;
  return format(date, "dd/MM, HH:mm", { locale: ptBR });
}

interface Props {
  notification: Notification;
  isSelected: boolean;
  onClick: () => void;
  index?: number;
  isChecked: boolean;
  onToggleCheck: (id: string) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onDelete: (id: string) => void;
  onRestore?: (id: string) => void;
  isTrash?: boolean;
  hasAnyChecked: boolean;
  isFocused?: boolean;
}

export function InboxNotificationRow({
  notification,
  isSelected,
  onClick,
  index = 0,
  isChecked,
  onToggleCheck,
  onArchive,
  onUnarchive,
  onDelete,
  onRestore,
  isTrash = false,
  hasAnyChecked,
  isFocused = false
}: Props) {
  const iconConfig =
    categoryIcon[notification.category] ?? categoryIcon.timesheet;
  const CategoryIcon = iconConfig.icon;
  const showCheckbox = hasAnyChecked || isChecked;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter") onClick();
      }}
      aria-selected={isSelected}
      className={cn(
        "group relative flex items-start gap-2.5 px-2.5 py-2.5 sm:px-3 sm:py-3 cursor-pointer border-b transition-colors border-l-[3px]",
        "animate-in fade-in-0 slide-in-from-bottom-1 duration-200 fill-mode-backwards",
        "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        notification.is_read ? "border-l-transparent" : "border-l-primary",
        isSelected
          ? "bg-accent"
          : isChecked
            ? "bg-accent/50 hover:bg-accent/60"
            : "hover:bg-muted/50",
        isFocused && !isSelected && "ring-2 ring-inset ring-primary/40"
      )}
      style={{ animationDelay: `${index * 30}ms` }}
    >
      {/* Checkbox / unread-dot area */}
      <div className="flex-shrink-0 w-5 flex items-center justify-center mt-1 relative">
        {/* Unread dot — desktop only, hidden when checkbox is visible */}
        {!showCheckbox && !notification.is_read && (
          <div className="absolute inset-0 hidden sm:flex items-center justify-center group-hover:hidden pointer-events-none">
            <div className="h-2 w-2 rounded-full bg-primary transition-all duration-200" />
          </div>
        )}
        {/* Checkbox: always visible on mobile (touch), hover-only on desktop */}
        <div
          className={cn(
            "transition-opacity duration-200",
            showCheckbox
              ? "opacity-100"
              : "sm:opacity-0 sm:group-hover:opacity-100"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <Checkbox
            checked={isChecked}
            onCheckedChange={() => onToggleCheck(notification.id)}
            aria-label={`Selecionar notificação: ${notification.title}`}
          />
        </div>
      </div>

      {/* Category icon */}
      <div
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-md flex-shrink-0 mt-0.5",
          iconConfig.bg,
          iconConfig.text
        )}
      >
        <CategoryIcon className="h-4 w-4" />
      </div>

      {/* Body */}
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-sm truncate",
            notification.is_read ? "font-normal" : "font-medium"
          )}
        >
          {notification.title}
        </p>
        <div className="flex flex-wrap items-center gap-1 mt-0.5">
          {notification.message && (
            <p className="text-xs text-muted-foreground truncate max-w-[180px]">
              {notification.message}
            </p>
          )}
        </div>
      </div>

      {/* Meta — timestamp, desktop only */}
      <div className="text-right shrink-0 hidden sm:block">
        <p className="text-[11px] text-muted-foreground">
          {formatTime(notification.created_at)}
        </p>
      </div>

      {/* Quick actions on hover — desktop only, hidden in bulk-select mode */}
      {!hasAnyChecked && (
        <div
          className={cn(
            "absolute right-2 top-1/2 -translate-y-1/2",
            "hidden sm:flex opacity-0 group-hover:opacity-100 transition-opacity duration-150",
            "bg-card border rounded-md shadow-sm p-0.5 gap-0.5"
          )}
        >
          {isTrash ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label="Restaurar notificação"
              onClick={(e) => {
                e.stopPropagation();
                onRestore?.(notification.id);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <>
              {notification.is_archived ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label="Desarquivar notificação"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnarchive(notification.id);
                  }}
                >
                  <ArchiveX className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label="Arquivar notificação"
                  onClick={(e) => {
                    e.stopPropagation();
                    onArchive(notification.id);
                  }}
                >
                  <Archive className="h-3.5 w-3.5" />
                </Button>
              )}
              {/* A confirmação vive num portal, mas o clique sobe pela árvore do React até a linha. */}
              <span className="contents" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <ConfirmarAcao
                  titulo={`Excluir “${notification.title}”?`}
                  rotuloConfirmar="Excluir"
                  onConfirmar={() => onDelete(notification.id)}
                  gatilho={
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Excluir notificação">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  }
                />
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
