'use client'

import FormatBold from '@mui/icons-material/FormatBold'
import FormatItalic from '@mui/icons-material/FormatItalic'
import FormatListBulleted from '@mui/icons-material/FormatListBulleted'
import FormatListNumbered from '@mui/icons-material/FormatListNumbered'
import Box from '@mui/material/Box'
import FormHelperText from '@mui/material/FormHelperText'
import FormLabel from '@mui/material/FormLabel'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { EditorContent, useEditor, useEditorState, type JSONContent } from '@tiptap/react'
import { useId, useState } from 'react'
import { fromRichDoc, tagsIn, toRichDoc, type RichDoc } from '@/lib/rich-text'
import { RICH_TEXT_EXTENSIONS } from './extensions'

/**
 * The editor for TEXT blocks and long-text fields (lib/rich-text.ts). Loads
 * the text once, as it is when mounted (remount it with a `key` to load
 * another), and reports the stored string only when someone edits: until
 * then the page keeps the text exactly as loaded. Empty is null.
 */
export function RichTextEditor({
  label,
  value,
  onChange,
  required = false,
  readOnly = false,
  error,
  lang,
}: {
  label: string
  value: string | null
  onChange: (next: string | null) => void
  required?: boolean
  readOnly?: boolean
  error?: string
  /** The text's language, for the browser's fonts and spelling: "hi" for Hindi. */
  lang?: string
}) {
  const [doc] = useState(() => toRichDoc(value))
  if (!doc) {
    return (
      <HtmlFallback
        label={label}
        value={value}
        onChange={onChange}
        required={required}
        readOnly={readOnly}
        error={error}
        lang={lang}
      />
    )
  }
  return (
    <Rich
      label={label}
      doc={doc}
      onChange={onChange}
      required={required}
      readOnly={readOnly}
      error={error}
      lang={lang}
    />
  )
}

function Rich({
  label,
  doc,
  onChange,
  required,
  readOnly,
  error,
  lang,
}: {
  label: string
  doc: RichDoc
  onChange: (next: string | null) => void
  required: boolean
  readOnly: boolean
  error?: string
  lang?: string
}) {
  const labelId = useId()
  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: doc as JSONContent,
    editable: !readOnly,
    // Rendered on the server too (a client component still prerenders).
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelId,
        ...(lang && { lang }),
        ...(required && { 'aria-required': 'true' }),
        ...(readOnly && { 'aria-readonly': 'true' }),
      },
    },
    onUpdate: ({ editor: e }) => {
      const html = fromRichDoc(e.getJSON() as RichDoc)
      onChange(html === '' ? null : html)
    },
  })
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive('bold') ?? false,
      italic: e?.isActive('italic') ?? false,
      list: e?.isActive('bulletList') ?? false,
      numbered: e?.isActive('orderedList') ?? false,
    }),
  })

  return (
    <Box>
      <FormLabel
        id={labelId}
        required={required}
        error={!!error}
        sx={{ display: 'block', mb: 0.5 }}
      >
        {label}
      </FormLabel>
      <Box
        sx={{
          border: 1,
          borderColor: error ? 'error.main' : 'divider',
          borderRadius: 1,
          '&:focus-within': {
            borderColor: 'primary.main',
            boxShadow: (t) => `0 0 0 1px ${t.palette.primary.main}`,
          },
        }}
      >
        {!readOnly && (
          <ToggleButtonGroup
            size="small"
            aria-label={`${label}: formatting`}
            sx={{ p: 0.5, borderBottom: 1, borderColor: 'divider', width: '100%', borderRadius: 0 }}
          >
            <ToggleButton
              value="bold"
              selected={active?.bold}
              aria-label="Bold"
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <FormatBold fontSize="small" />
            </ToggleButton>
            <ToggleButton
              value="italic"
              selected={active?.italic}
              aria-label="Italic"
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <FormatItalic fontSize="small" />
            </ToggleButton>
            <ToggleButton
              value="list"
              selected={active?.list}
              aria-label="Bulleted list"
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <FormatListBulleted fontSize="small" />
            </ToggleButton>
            <ToggleButton
              value="numbered"
              selected={active?.numbered}
              aria-label="Numbered list"
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            >
              <FormatListNumbered fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
        )}
        <Box
          sx={{
            '& .ProseMirror': {
              minHeight: readOnly ? 0 : 96,
              px: 1.5,
              py: 1,
              outline: 'none',
              typography: 'body1',
              color: readOnly ? 'text.secondary' : 'text.primary',
            },
            '& .ProseMirror p': { m: 0 },
            '& .ProseMirror ul, & .ProseMirror ol': { my: 0, pl: 3 },
            '& .ProseMirror > * + *': { mt: 1.5 },
          }}
        >
          <EditorContent editor={editor} />
        </Box>
      </Box>
      {error && <FormHelperText error>{error}</FormHelperText>}
    </Box>
  )
}

/**
 * Text written with formatting the editor doesn't offer (a link, a <p>): the
 * rich editor would drop it, so it is edited as HTML, as stored.
 */
function HtmlFallback({
  label,
  value,
  onChange,
  required,
  readOnly,
  error,
  lang,
}: {
  label: string
  value: string | null
  onChange: (next: string | null) => void
  required: boolean
  readOnly: boolean
  error?: string
  lang?: string
}) {
  const tags = tagsIn(value ?? '')
    .map((t) => `<${t}>`)
    .join(' ')
  return (
    <TextField
      label={`${label} (HTML)`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
      multiline
      minRows={3}
      fullWidth
      required={required}
      error={!!error}
      slotProps={{
        input: { readOnly, sx: { fontFamily: 'monospace', fontSize: 14 } },
        htmlInput: { lang },
      }}
      helperText={
        error ??
        (tags
          ? `This text uses formatting the editor doesn’t offer (${tags}), so it is shown as HTML to keep it as it is.`
          : 'This text is written in a way the editor can’t keep exactly, so it is shown as HTML to keep it as it is.')
      }
    />
  )
}
