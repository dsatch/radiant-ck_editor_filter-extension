require "rails/test_helper"

module RadiantCkEditorFilter
  class FilterTest < ActiveSupport::TestCase
    test "CKEditor is among the filters, by its old name, and keeps the text as written" do
      assert_includes TextFilter.descendants_names, "CKEditor"
      text = %(\n<p>Kia ora <r:title /> &amacr;</p>\n<r:if_content part="x"><b>y</b></r:if_content>\n)
      assert_equal text, CkEditorFilter.filter(text)
      part = PagePart.new(name: "body", filter_id: "CKEditor", content: text)
      assert_equal text, part.filter.filter(part.content)
    end

    test "the extension is registered with Radiant" do
      assert_equal "CKEditor Filter", Engine.extension_name
      assert_equal VERSION, Engine.version
    end
  end
end
