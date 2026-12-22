# The filter for text members write with the small editor: cleaned
# (RadiantCkEditorFilter::MemberText) each time it's shown.
class MemberTextFilter < TextFilter
  filter_name "Formatted Text"

  def filter(text) = RadiantCkEditorFilter::MemberText.clean(text)
end
