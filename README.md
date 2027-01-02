# Radiant CKEditor Filter Extension

CKEditor as a filter for [Radiant CMS](https://github.com/radiant/radiant)
page parts and, with the reader extension, reader messages: choosing the
"CKEditor" filter puts CKEditor in place of the text box. The text is kept
as the editor writes it.

This is the Rails 8 version (the `rails8` branch) of Benny Degezelle's
extension, with CKEditor 5 in place of CKEditor 4. The old code is kept in
`legacy/` for reference, with the editor script NZFFA and Specialty Timbers
NZ ran (`legacy/nzffa/`).

## Installing

Add the gem to the site's Gemfile, after Radiant:

```ruby
gem "radiant_ck_editor_filter", github: "dsatch/radiant-ck_editor_filter-extension", branch: "rails8"
```

There's nothing to copy into `public/` and no migration. The editor loads
through Radiant's importmap; CKEditor's own script (about 2 MB) is only
fetched on a page with an editor on it.

## Settings

On Radiant's settings page, under "CKEditor":

- `ck_editor.contents_css`: a stylesheet the editor's text is shown with,
  such as the site's own (NZFFA's and Specialty Timbers' sites used
  `/css/2019-shared-with-ckeditor.css`). Its rules apply to the editor's text
  only. Blank for none.
- `ck_editor.special_characters`: extra special characters, separated by
  spaces, shown as a "Site" group in the special characters button, such as
  `ā Ā ē Ē ī Ī ō Ō ū Ū ✓`.

- `ck_editor.table_styles`: classes from the site's stylesheet for tables,
  separated by commas, such as `px1, px4, Floating box = px1 floatbox`. The
  part before `=` is the name in the menu. See Tables.

## Radius tags

Each Radius tag is shown as a label in the text, such as `<r:title />`, and
written back as it was. A label moves, copies and deletes whole. It can be
made bold or put in a link like the words round it. Double-click it, or press
Enter with it selected, to change the tag. Tags pasted as words become
labels.

The **Insert code** button (`<>`) puts Radius tags, HTML, or both where the
cursor is. To change several tags at once, select them and press the same
button, now **Edit the selected code**: they open together as one piece of
code. Click one tag of a pair, such as `<r:find>`, and press the button, and
everything up to its closing tag opens. A selection that runs from one
paragraph into another opens both paragraphs whole. Save with the box empty to
delete what was selected.

A tag's code opens with the `<div>`, `<p>` or other container round it, if there's
nothing else in that, so both can be changed together, such as to give the div a
class. If there's more in the container, **Show what's round it** brings in the next
one out, with everything in it. Press it again for the one round that. A list or
table comes in whole.

An opening or closing tag can't be dragged on its own, as that would leave its
partner behind. To move a pair, select all of it, then cut and paste.

Some things CKEditor 5 has no place for, and would move or drop: a loop
round list items or table rows (`<ul><r:children:each><li>...`), or a second
picture in one `<figure>`. The smallest part round one of these is shown as
a grey box of code, with an **Edit** button, and is written back as it was.
The rest of the text is edited as usual. This is worked out each time a text
goes into the editor, by comparing its tags, words, pictures and links with
what CKEditor would make of them, so any text can be opened and none of
these is lost.

With CKEditor 4, people put a `<span>` or a comment (`<!--<r:title />-->`)
round a tag to keep it from being changed. Neither is needed now, and tags
that have them still work.

## Add from the site

For people who don't know Radius, **Add from the site** is a menu of what a page
can show from the rest of the site:

- **List of pages**: those below this page, below another, below several in one
  list, two levels down, or related to this page. You choose how many, their
  order, and what to show of each. To use a design of your own, choose a snippet
  for each page.
- **Text from a page**: one part of another page, so the words are kept in one
  place.
- **A detail of this page**: its title, breadcrumbs, dates, author, or a link to
  the page above.
- **Next and previous links**, through the pages in a section.
- **Snippet**.
- **Only show to some people**: see [Showing a part to some people](#showing-a-part-to-some-people).
- Forms from other extensions, such as an officer's details, a group's files or a
  search box. The menu has only those the site's extensions give it.
- **Put tags together**: starts from nothing, with tags of your choice. See
  [Tags inside tags](#tags-inside-tags).
- **Find another tag**: a search of every Radius tag the site has. The one you
  choose opens as code, with its example to finish.
- **Write code**: the same as the Insert code button.

Each has a short form, which says what visitors will see and shows the code it
writes. In the text it's a card with a **Change** button, or a label within a
sentence, which you double-click. **Edit code** opens the Radius tags, with the
container they're in. If you change them to something the form can't show, they stay in the text as code.

Only ordinary Radius tags are saved. Tags already in a text are shown as cards
and labels too, where a form would write exactly the same code.

Some choices need other extensions: snippets, related pages
([relations](https://github.com/dsatch/radiant-relations-extension)), first words
([reader](https://github.com/dsatch/radiant-reader-extension)) and first pictures
([Assets](https://github.com/dsatch/radiant-clipped-extension)). Without
[Page Finder](https://github.com/dsatch/radiant-direct_link-extension), you choose a
page by its number instead of its title. Messages don't have the menu, as these
tags are for pages. Nor do users who can't add Radius tags, with the page
permissions extension, and they don't have the Insert code button either.

### Tags inside tags

Tags are often put inside others: go to a group, then to its secretary, and show
their phone number. A nest like that is one card, or one label in a sentence, which
says what the whole of it does. **Change** shows each tag as a box, with what's
between its opening and closing tags inside it:

- **Use**: another page, a group, a person.
- **For each**: once for every page, file or topic there is.
- **Only if**: what's inside shows only when something is so.
- Something to show: a title, a link, a phone number, or words of your own.

Each box has its tag's name beside it. The **+** buttons add something where they
are: **Add to each one**, inside a list, shows it once for each page, and the button
below shows it once, after them all. Between two boxes, the button appears when the
mouse is over it. Only what works at that place is offered: a phone number needs a
person's box to go in.

Click a box to change its details, move it, or remove it with or without what's in
it. To put another box round it, press **Only show this if…**, **Repeat this for
each…**, **Show this from another page or group…** or **Hide this…**. If a change
leaves a box where its tag can't work, the box says so. **Undo** takes back one change
at a time.

HTML that's only how things look, such as a list's bullets, is hidden, and looked
after: what's added to a list goes inside its items, and the bullets go when the list
does. Tick **Show the HTML too** to see it as boxes, and to change it. Your browser
remembers the tick.

Under the boxes is **what visitors would see**, drawn by the site as you go, for
somebody who isn't signed in. Nothing is saved, and links and scripts don't work in
it. **Do more**, in the other forms, opens their tags as boxes. **Do less** goes back
to the form, with any changes. It's there while the form can show all of the tags.

A tag that hasn't been described to the editor is shown by its own name. It can still
be moved, removed, and added to.

Nests with tables, forms, comments or long passages of text in them stay as code, as
do contact forms. Code that isn't changed is saved exactly as it was.

### Showing a part to some people

With the [membership manager](https://github.com/dsatch/Radiant-membership-manager-extension),
**Only show to some people** puts a frame round the paragraph you're in, or those
you've selected. Choose members, people who aren't members, or people in certain
groups. You can add a second frame, with something different for everybody else.
What's in a frame is edited as usual. Click the frame's name to change who sees it,
or to remove the frame and keep the text.

The tags are `<r:if_member>` and `<r:unless_member>`. Those already round whole
paragraphs are shown as frames too. Within a sentence they're labels.

This changes what a page shows. It doesn't protect it: for anything confidential,
use a page only members can open.

### Forms from other extensions

An extension can add its own forms, in Ruby, in its engine's `config.to_prepare`:

```ruby
if defined?(RadiantCkEditorFilter) && RadiantCkEditorFilter.respond_to?(:form)
  RadiantCkEditorFilter.list("forums") { Forum.order(:name).pluck(:id, :name) }
  RadiantCkEditorFilter.form "latest_topics", needs: "forum:topics:latest", block: true,
    fields: { number: { type: :number, start: 5 } },
    code: '<r:forum:topics:latest limit="%{number}" />'
end
```

- `code` is what the form writes, with `%{field}` where a field's part goes.
- `needs` is a tag the site must have, or several.
- `group` is where it goes in the menu: `:people`, `:files` or `:extensions`, which
  it is if you leave it out.
- `block: true` is for a tag that shows paragraphs or a list, so it gets a card of
  its own. Code with a `<p>`, `<ul>` or the like in it always does.
- `here: true` is for a tag about the page it's on.
- `warn` gives the choices that bring up the form's warning, such as
  `{ show: %w[phone email] }`.

Each field has a `type`:

- `:choice` or `:menu`, with `options`: each choice and the code it writes. That
  code can have other fields in it, which show only while it's chosen.
- `:menu` with `list`: one of a list's values. Add `blank: true` if it needn't be
  chosen, and `code: ' id="%{value}"'` for what goes round it. A form isn't offered
  while a list it needs is empty. The reader extension gives `groups`.
- `:ticks`, with `options`, for any of them. `join` goes between them, `several`
  goes round more than one, as in `"<p>%{ticked}</p>"`, and `required: true` asks for
  at least one.
- `:number`, from 1.

The words go in the extension's locale file, under `site_forms`:

```yaml
en:
  site_forms:
    latest_topics:
      name: "Latest forum topics"
      about: "What people are talking about, as a list of links"
      said: "the latest %{number}"
      fields:
        number:
          label: "How many"
```

`said` is what the card says. A form can also have a `note` and a `warning`. A field
can have a `hint`, `options` (each choice's words), `said` (each choice's words on
the card, if they're different) and `blank` (the words for no choice).

A form knows its own code again, so nothing extra is saved with a page. Code it
would write differently stays as code.

### Tags from other extensions

So these boxes can put an extension's tags in words, describe them beside its forms:

```ruby
if RadiantCkEditorFilter.respond_to?(:tag)
  RadiantCkEditorFilter.tag "group", job: :go, to: :group,
    fields: { id: { type: :menu, list: "groups" } }
  RadiantCkEditorFilter.tag "group:name", job: :show, in: :group, write: "name"
  RadiantCkEditorFilter.tag "group:if_levy", job: :if, in: :group, write: "if_levy", opposite: true
end
```

- The name is the tag's whole name. Only tags the site has are offered. A part that
  varies, such as an officer's role, is written `"%{role}:reader"`, with a field
  called `role` whose type is `:name`.
- `job` is `:go`, `:each`, `:if`, `:show` or `:hide`.
- `in` is the place it works in: `:page`, which everything starts in, or one that
  another tag goes `to`. Leave it out for a tag that works anywhere.
- `write` is how it's written there, if that's shorter than its name.
- `opposite: true` is for an `if_` tag that has an `unless_` one.
- `with` is a tag that always goes straight inside it, such as `each` in `aggregate`,
  so that the two are one box.
- `offer: false` is for a tag to put in words but not offer.

`fields` are its attributes. Each has a `type`: `:text`, `:number`, `:menu` (with
`options` or a `list`), `:page`, `:pages`, `:order`, `:name`, or `:inside` for the
words in the tag. `start` is what it has to begin with, and `required: true` asks for
it.

The words go under `site_tags`, with `_` for each colon:

```yaml
en:
  site_tags:
    group:
      name: "A group"
      said: "the group: %{id}"
      place: "a group"
      fields: { id: { label: "Which group", blank: "this page's own" } }
    group_if_levy: { name: "It has a levy", said: "the group has a levy", said_not: "the group has no levy" }
```

`name` is its button, and `said` its box, where `%{whose}` is the page it's inside, or
"this page". `place` is for a tag that goes somewhere, to finish the sentence "This spot
is about …".

## Pictures and files

With the [assets extension](https://github.com/dsatch/radiant-clipped-extension)
installed, the toolbar has a button to choose a picture or file from Assets,
on pages and messages. Pictures can also be dropped or pasted into the text:
they're saved in Assets and shown where they were put. Another kind of file
opens the upload form, and goes in as a link. The text can be edited while
files are on their way, and Save waits for them.

Another extension that keeps files can do the same: `files_plugin.js` says
how.

## Links to pages

With [Page Finder](https://github.com/dsatch/radiant-direct_link-extension)
installed, the link button's form has **Page on this site**. Type part of a
page's title or address, and choose it. The words that are selected become a
link, or the page's title goes in if none are.

The link has the page's id, as `<r:find id='12'><r:path/></r:find>`, so it
still works when the page is moved or renamed. Click a link in the text to see
which page it goes to. A link to a page that isn't published works once it is.
In a message the link has the site's address too. Users who can't add Radius
tags, with the page permissions extension, get the page's address instead.

The link form also shows Radius tags in an address as they're written, and
they can be typed there.

Another extension can find the pages: `links_plugin.js` says how.

To put a link on a picture, click it, then the link button at the end of its own
toolbar. It opens the same form, so a picture can link to a page too.

## Writing

Type `*` or `-` and a space at the start of a line to begin a bulleted list, or
`1.` and a space for a numbered one. If you didn't want a list, press Backspace
straight away. The number of words is shown below the editor. Radius tags aren't
counted, nor are the words they put in the page.

## Headings and divs

The toolbar's first box has **Paragraph**, **Heading 1** to **Heading 4** and
**Div**. Each heading is the tag of its number, so Heading 4 is an `h4`. Most
layouts show the page's title as its `h1`, so headings in the text usually start at
Heading 2. **Div** puts the paragraph's words in a `<div>` instead. Divs already in a
page are kept, whatever is in them.

With a card or a box of code selected, **Div** puts a `<div>` round it, and choosing
it again, or **Paragraph**, takes off one that has nothing else in it. To give the
div a class, open the card's code.

## Source

The **Source** button shows the whole text as HTML. It opens at the line you were on,
which is coloured for a moment, and goes back to the same place.

## Pasting

Pasting from Word, Google Docs or a web page keeps headings, bold, italics,
crossed-out words, subscripts, superscripts, lists, links, tables and quotes.
Fonts, colours, sizes, underlining, alignment and pictures are left out: add
pictures from Assets. The page's title is its first heading, so a document's
"Heading 1" becomes Heading 2 (an `h2`), and the rest follow.

A link to a page on the site is saved without the site's address, as
`/adverts/`, so it still works if the site moves to another one. That's so in the
link form too. The editor knows the address you're using and those in Radiant's
settings, `site.host` and `dev.host`, with or without `www`. In a message, links
keep the address, as it's read elsewhere.

Text from a PDF comes with a line break wherever the page's edge was. Those
lines are joined into paragraphs, and words split by a hyphen are mended. A
list, an address or a poem keeps its lines. PDFs differ, so check the text: two
paragraphs can run together where the first one's last line is full, and a PDF's
tables and columns can come out of order.

The toolbar's **Paste** menu has both ways to paste:

- **Paste with formatting**, as above: the same as Ctrl+V, or ⌘V on a Mac.
- **Paste without formatting**: just the words, in paragraphs, with a PDF's lines
  joined. The same as Ctrl+Shift+V, or ⌘⇧V on a Mac.

The browser may ask first whether the clipboard can be read. If it can't, the
editor asks you to paste with the keyboard, and does it the way you chose.

## Tables

Click in a table for its toolbar. **Header row** and **Header column**, in the
Row and Column menus, mark the headings, which screen readers read out with each
cell. Drag the line between two columns to change their widths, or the table's
edge to change its own. The table's width is saved as a share of the space it's
in, and the columns' as shares of the table. The last button adds a caption, or
takes it off. A caption with no words isn't saved.

**Table style** gives the table one of the classes in the
`ck_editor.table_styles` setting, in place of any other from that list. Classes
that aren't in the list stay on the table. **Remove widths and formatting**, in
the same menu, takes out inline styles, widths, borders, padding and colours
from the table, its rows and its cells, so the class says how it looks:
`<table class="px4">` and plain cells. Headings, merged cells, classes and the
formatting of the words stay.

## A small editor for members

For text members write on the public site, such as the membership manager's
branch messages, there's an editor with a few buttons: bold, italic,
underline, lists, links, undo and redo. After the form's text box:

```erb
<%= render "radiant_ck_editor_filter/member_editor", textarea: "message_body", flag: "formatted" %>
```

It needs nothing in the site's layout. The form sends the `flag` field as
"1" when the text came from the editor; without JavaScript the plain text
box is used, and the field isn't sent. `html` gives the editor its text when
the text box has plain text, and `note` is the id of a note to remove when
the editor starts.

Clean what's sent with `RadiantCkEditorFilter::MemberText.clean(text)`, or
show it with the "Formatted Text" filter, which does the same. Only what the
buttons make is kept, and links only to `http`, `https` and `mailto`
addresses. Other HTML and all Radius tags are removed, and web addresses in
the text become links.

With `rich: true` it also has headings, strikethrough, quotes, alignment,
images and tables, for the forum extension. `MemberText` doesn't keep those,
so the page must clean the text itself. To put HTML at the cursor, such as
an attached picture, send the text box a cancelable `member-editor:insert`
event with it as `detail.html`.

## What changed from the CKEditor 4 version

Kept: the toolbar's buttons, in CKEditor 5's terms (headings, bold,
italic, strikethrough, sub- and superscript, alignment, lists, indents,
quotes, find and replace, images, tables, horizontal lines, special
characters, links, anchors as bookmarks, text and background colours, the
HTML source and full screen); any HTML (`allowedContent`); comments; image
alignment with the `image-align-left`, `-center` and `-right` classes. Tables are written
without CKEditor 5's `<figure>` or its own classes.

The asset bucket button is now the Assets button (see above). Pasting kept
only the words, which is now in the Paste menu (see Pasting).

Not kept: the page preview button (Radiant 1's
page preview extension), the Styles menu (CKEditor 4's sample styles), and
the spell-check-as-you-type button, as the browser
checks the spelling instead, in the languages it's set to. "Paste from Word" is
now Paste with formatting, and "Paste code" is now Insert code, which also opens
code that's already there.

## Tests

```bash
bundle exec rake
```

runs the settings rules, the extension inside Radiant (`test/rails`), and,
where Node is installed, the rules for Radius tags (`test/javascript`, with
Node's test runner).

## Licence

The extension's own code is MIT-licensed (`LICENSE`). The CKEditor 5 it
bundles, in `vendor/javascript/ckeditor5` and `vendor/stylesheets/ckeditor5`,
is CKSource's, used unchanged under the GNU General Public License version
2 or later (`vendor/javascript/ckeditor5/LICENSE.md` and `COPYING.GPL`),
with CKEditor's `GPL` licence key; its version and where it came from are
in `vendor/javascript/ckeditor5/VERSION`.

## Credits

Benny Degezelle ([Gorilla Webdesign](http://www.gorilla-webdesign.be)) wrote
the extension, with Jon Kinney. Rails 8 version by Dean Satchell.
