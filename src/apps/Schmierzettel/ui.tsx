import { Button } from "#/components/ui/button";
import { Card, CardContent, CardFooter } from "#/components/ui/card";
import { Textarea } from "#/components/ui/textarea";
import { Badge } from "#/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import { LinkifiedText } from "#/components/clickable-links";
import { InlineEditInput } from "#/components/inline-edit-input";
import { IconCalendarDue, IconPlus } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { formatDueDate, parseNaturalLanguageDate } from "#/utils";
import dayjs from "dayjs";
import { Masonry } from "masonic";
import { useSchmierzettelData } from "./app";
import { ArchivedNote, Note, Notification } from "./schema";
import { useNavigate, useSearch } from "@tanstack/react-router";
import z from "zod";
import {
  EditableNotificationsList,
  NotificationBadges,
  NtfyshConfigurer,
} from "./notifications";

// todo: review AI-generated changes on "feat(Schmierzettel): due dates"

export function SchmierzettelUI() {
  const search = useSearch({ strict: false });
  const parsedSearch = z
    .object({
      newNote: z.string().optional(),
      note: z.string().optional(),
    })
    .safeParse(search).data;
  const navigation =
    parsedSearch?.newNote === ""
      ? { page: "note", existingNoteId: undefined }
      : parsedSearch?.note
        ? { page: "note", existingNoteId: parsedSearch.note }
        : { page: "home" };

  const _navigate = useNavigate();
  const navigateToHome = () =>
    _navigate({ to: "." /* for looser type checking on search */ });
  const navigateToNewNote = () =>
    // @ts-expect-error: search params are not validated here
    _navigate({ to: ".", search: { newNote: "" } });
  const navigateToNote = (noteId: string | null) =>
    _navigate({
      to: ".",
      // @ts-expect-error: search params are not validated here
      search: { note: noteId ?? undefined },
    });

  const { data } = useSchmierzettelData();

  if (navigation.page === "home") {
    return (
      <>
        <div className="mt-2">
          <NtfyshConfigurer />
        </div>
        <SchmierzettelNotes
          onOpenNote={(noteId) => navigateToNote(noteId)}
          onCreateNote={() => navigateToNewNote()}
        />
      </>
    );
  }
  if (navigation.page === "note") {
    const note = data.notes.find(
      (note) => note.id === navigation.existingNoteId,
    );
    return (
      <CaptureOrEditNoteDialog
        existingNote={note ?? null}
        navigateToHome={navigateToHome}
      />
    );
  }
}

function SchmierzettelNotes({
  onOpenNote,
  onCreateNote,
}: {
  onOpenNote: (noteId: string) => void;
  onCreateNote: () => void;
}) {
  const { data, readonly } = useSchmierzettelData();
  const sortedNotes = useMemo(
    () =>
      [...data.notes].sort((a, b) => {
        // sort by due date, and the then those without by creation date
        if (a.dueAt === undefined && b.dueAt === undefined) {
          return a.createdAt - b.createdAt;
        }
        if (a.dueAt === undefined) return 1;
        if (b.dueAt === undefined) return -1;
        return a.dueAt - b.dueAt || a.createdAt - b.createdAt;
      }),
    [data.notes],
  );
  return (
    <div className="typeset mt-4">
      <h1>Notes</h1>
      {sortedNotes.length === 0 && (
        <div className="text-muted-foreground italic">No notes yet.</div>
      )}
      {!readonly && (
        <div className="my-4">
          <CreateNoteButton onClick={onCreateNote} />
        </div>
      )}
      <div className="flex flex-wrap gap-4">
        <Masonry
          key={sortedNotes.map((note) => note.id).join("|")} // trigger re-render when the note set or order changes
          items={sortedNotes}
          columnGutter={16}
          columnWidth={300}
          overscanBy={5}
          render={(data) => (
            <NoteCard
              note={data.data}
              onOpen={() => onOpenNote(data.data.id)}
            />
          )}
        ></Masonry>
      </div>

      <h1 className="text-muted-foreground">Archived Notes</h1>
      {data.archivedNotes.length === 0 && (
        <div className="text-muted-foreground italic">
          No archived notes yet.
        </div>
      )}
      <div className="flex flex-wrap gap-4">
        <Masonry
          key={data.archivedNotes.length} // trigger re-render when notes change, see error that is otherwise thrown
          items={data.archivedNotes}
          columnGutter={16}
          columnWidth={300}
          overscanBy={5}
          render={(data) => <ArchivedNoteCard note={data.data} />}
        ></Masonry>
      </div>
    </div>
  );
}

function NoteCard({ note, onOpen }: { note: Note; onOpen: () => void }) {
  return (
    <Card
      size="sm"
      className="w-full h-fit cursor-pointer hover:bg-muted"
      onClick={onOpen}
    >
      <CardContent className="flex-1 overflow-y-auto flex flex-col gap-2">
        <div className="whitespace-pre-line">
          <LinkifiedText text={note.content} />
          {note.content.trim().length === 0 && (
            <span className="text-muted-foreground italic">Empty Note</span>
          )}
        </div>
        {note.dueAt !== undefined && <DueDateBadge dueAt={note.dueAt} />}
        {note.notifications.length > 0 && (
          <NotificationBadges notifications={note.notifications} />
        )}
      </CardContent>
    </Card>
  );
}

function ArchivedNoteCard({ note }: { note: ArchivedNote }) {
  return (
    <Card size="sm" className="w-full h-fit">
      <CardContent className="flex-1 overflow-y-auto flex flex-col gap-2">
        <div className="whitespace-pre-line text-muted-foreground">
          <LinkifiedText text={note.content} />
          {/* archived notes can be assumed to be non-empty */}
        </div>
        {note.dueAt !== undefined && <DueDateBadge dueAt={note.dueAt} muted />}
      </CardContent>
    </Card>
  );
}

function DueDateBadge({
  dueAt,
  muted = false,
}: {
  dueAt: number;
  muted?: boolean;
}) {
  // highlight notes due tomorrow or earlier
  const urgent = dueAt < dayjs().add(2, "day").startOf("day").valueOf();
  return (
    <Badge
      variant={muted ? "outline" : urgent ? "destructive" : "secondary"}
      className={
        muted
          ? "text-muted-foreground"
          : urgent
            ? "border-destructive/60"
            : "border-neutral-300/60 dark:border-white/40"
      }
    >
      <IconCalendarDue />
      {formatDueDate(dueAt)}
    </Badge>
  );
}

function EditableDueDate({
  dueAt,
  setDueAt,
}: {
  dueAt: number | undefined;
  setDueAt: (dueAt: number | undefined) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {dueAt !== undefined && (
        <RemovableDueDate dueAt={dueAt} onRemove={() => setDueAt(undefined)} />
      )}
      <DueDateAdder
        key={dueAt ?? "none"}
        hasDueDate={dueAt !== undefined}
        setDueAt={setDueAt}
      />
    </div>
  );
}

function RemovableDueDate({
  dueAt,
  onRemove,
}: {
  dueAt: number;
  onRemove: () => void;
}) {
  return (
    <Item variant="outline" size="xs">
      <ItemMedia variant="icon">
        <IconCalendarDue />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{formatDueDate(dueAt)}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <Button variant="outline" size="sm" onClick={onRemove}>
          Remove
        </Button>
      </ItemActions>
    </Item>
  );
}

function DueDateAdder({
  hasDueDate,
  setDueAt,
}: {
  hasDueDate: boolean;
  setDueAt: (dueAt: number) => void;
}) {
  return (
    <InlineEditInput
      placeholder={hasDueDate ? "Change due date..." : "Add Due Date"}
      value=""
      validate={(value) =>
        value.trim() === "" || parseNaturalLanguageDate(value)
          ? "valid"
          : { error: "Could not understand that date." }
      }
      onSave={(value) => {
        const dueAt = parseNaturalLanguageDate(value)?.getTime();
        if (dueAt !== undefined) setDueAt(dueAt);
      }}
    />
  );
}

function CreateNoteButton({ onClick }: { onClick: () => void }) {
  return (
    <>
      <Button onClick={onClick}>
        <IconPlus />
        Capture Note
      </Button>
    </>
  );
}

function CaptureOrEditNoteDialog({
  existingNote,
  navigateToHome,
}: {
  existingNote: Note | null;
  navigateToHome: () => void;
}) {
  const { dispatchOperation } = useSchmierzettelData();
  const [noteTextInput, setNoteTextInput] = useState(
    existingNote?.content || "",
  );
  const [notifications, setNotifications] = useState<Notification[]>(
    existingNote?.notifications || [],
  );
  const [dueAt, setDueAt] = useState<number | undefined>(existingNote?.dueAt);
  return (
    <Card className="mt-4 w-full mx-auto max-w-[500px] [--card-spacing:--spacing(4)]">
      <CardContent className="flex flex-col gap-4">
        <Textarea
          placeholder="Enter your note here"
          value={noteTextInput}
          onChange={(e) => setNoteTextInput(e.target.value)}
          cols={30}
        />
        <EditableDueDate dueAt={dueAt} setDueAt={setDueAt} />
        <EditableNotificationsList
          notifications={notifications}
          setNotifications={setNotifications}
        />
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <Button variant="outline" onClick={navigateToHome}>
          Cancel
        </Button>
        {dispatchOperation && existingNote && (
          <Button
            variant="destructive"
            onClick={() => {
              dispatchOperation("archiveNote", {
                id: existingNote.id,
                timestamp: Date.now(),
              });
              navigateToHome();
            }}
          >
            Archive
          </Button>
        )}
        {dispatchOperation && (
          <Button
            disabled={noteTextInput.trim() === ""}
            onClick={async () => {
              if (existingNote) {
                dispatchOperation("updateNote", {
                  id: existingNote.id,
                  content: noteTextInput,
                  timestamp: Date.now(),
                  dueAt: dueAt ?? null,
                  notifications,
                });
              } else {
                dispatchOperation("addNote", {
                  content: noteTextInput,
                  timestamp: Date.now(),
                  dueAt,
                  notifications,
                });
              }
              navigateToHome();
            }}
          >
            Save
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
