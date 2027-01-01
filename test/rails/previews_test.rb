require "rails/test_helper"

module RadiantCkEditorFilter
  # What visitors would see, in the outline.
  class PreviewsTest < ActionDispatch::IntegrationTest
    include AdminPages

    setup do
      @home = Page.create!(title: "Home", slug: "/", breadcrumb: "Home", status_id: Status[:published].id)
      @page = Page.create!(title: "Trees", slug: "trees", breadcrumb: "Trees", parent: @home, status_id: Status[:published].id)
      admin_sign_in
    end

    def preview(code, **where)
      post "/admin/ck_editor/preview", params: { code: code, **where }, as: :json
      response.parsed_body if response.successful?
    end

    test "the code is drawn on the page being edited, or a new one below its parent" do
      assert_equal({ "html" => "<p>Trees</p>" }, preview("<p><r:title /></p>", page_id: @page.id))
      assert_equal "Trees", preview("<r:parent:title />", parent_id: @page.id)["html"]
      assert_equal "/trees/", preview("<r:find id=\"#{@page.id}\"><r:path /></r:find>", page_id: @home.id)["html"]
      preview("<r:title />", page_id: 0)
      assert_response :not_found
    end

    test "code that isn't right says why, and nothing else" do
      assert_match(/find/, preview("<r:find><r:title /></r:find>", page_id: @page.id)["problem"])
      assert_predicate preview("<r:find id=\"1\">", page_id: @page.id)["problem"], :present?
      Page.define_method(:tags_fail) { raise "a secret" }
      Page.class_eval { tag("breaks") { |tag| tag.globals.page.tags_fail } }
      assert_equal({ "problem" => "" }, preview("<r:breaks />", page_id: @page.id))
    ensure
      Page.remove_method(:tags_fail, "tag:breaks")
    end

    test "no tag can save anything while it's drawn" do
      Page.class_eval { tag("renames") { |tag| tag.globals.page.update_column(:title, "Changed") && "Done" } }
      assert_equal({ "problem" => "" }, preview("<r:renames />", page_id: @page.id))
      assert_equal "Trees", @page.reload.title
    ensure
      Page.remove_method("tag:renames")
    end

    test "it's as a visitor who isn't signed in would see it" do
      Page.class_eval { tag("who") { RadiantReader::Reader.current&.name || "nobody" } }
      RadiantReader::Reader.current = RadiantReader::Reader.new(name: "Bo")
      assert_equal "nobody", preview("<r:who />", page_id: @page.id)["html"]
    ensure
      RadiantReader::Reader.current = nil
      Page.remove_method("tag:who")
    end

    test "it's only for somebody signed in who can use Radius tags" do
      preview("x" * 20_001, page_id: @page.id)
      assert_response :content_too_large
      Page.define_method(:editable_by_reader?) { |_| true }
      ::User.create!(name: "Editor", login: "editor", email: "editor@example.nz", password: "Rimu-2026", password_confirmation: "Rimu-2026")
      post "/admin/login", params: { username_or_email: "editor", password: "Rimu-2026" }
      preview("<r:title />", page_id: @page.id)
      assert_response :forbidden
      reset!
      assert_nil preview("<r:title />", page_id: @page.id)
    ensure
      Page.remove_method(:editable_by_reader?) if Page.method_defined?(:editable_by_reader?)
    end
  end
end
