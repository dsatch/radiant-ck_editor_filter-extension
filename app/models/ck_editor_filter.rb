# CKEditor as a filter for page parts and reader messages, as before: the
# text is kept as the editor wrote it, and choosing the filter on the edit
# page puts the editor in place of the text box.
class CkEditorFilter < TextFilter
  filter_name "CKEditor"

  def filter(text) = text
end
