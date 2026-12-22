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

## Radius tags

CKEditor 4 hid Radius tags and kept them where they were. CKEditor 5 keeps
text in its own document structure, which has no place for them, so here
each tag is shown as a marker in the text, such as `<r:title />`, and
written back as it was. A marker can be moved, deleted or retyped like any
other text.

Before the editor opens, it checks that every Radius tag would come back
exactly where it was. Where one wouldn't, for example a loop tag around list
items or table cells (`<ul><r:children:each><li>...`), which CKEditor 5
would move outside the list, the text stays as HTML in the text box, with a
note naming the tag. The same check runs when the Source view is closed: if
the HTML written there wouldn't survive, the editor closes and the text box
has that HTML.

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
alignment with the `image-align-left`, `-center` and `-right` classes;
pasting as plain text; the browser's spell checker off. Tables are written
without CKEditor 5's `<figure>`, though with a `table` class.

Not kept: the asset bucket button and dragging assets in (Radiant 1's
paperclipped and clipped extensions), the page preview button (Radiant 1's
page preview extension), the Styles menu (CKEditor 4's sample styles), and
the spell-check-as-you-type and paste-from-Word buttons. "Paste code" is
now a code block.

## Tests

```bash
bundle exec rake
```

runs the settings rules, the extension inside Radiant (`test/rails`), and,
where Node is installed, the Radius tag rules (`test/javascript`, with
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
