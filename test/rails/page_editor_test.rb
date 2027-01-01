require "rails/test_helper"

module RadiantCkEditorFilter
  # The editor's control on the page edit page: one for each part,
  # watching that part's text box and filter select.
  class PageEditorTest < ActionDispatch::IntegrationTest
    include AdminPages

    setup do
      @page = Page.create!(title: "Home", slug: "/", breadcrumb: "Home", status_id: Status[:published].id)
      @page.parts.create!(name: "body", filter_id: "CKEditor", content: "<p>Hi</p>")
      @page.parts.create!(name: "side bar", content: "Plain")
      admin_sign_in
    end

    test "each part has the editor's control, beside its filter select, with CKEditor among the filters" do
      get "/admin/pages/#{@page.id}/edit"
      assert_response :success
      assert_select "#part_body_filter_id option[selected]", "CKEditor"
      assert_select "#part_side-bar_filter_id option", "CKEditor"
      assert_select "#part-body p span.ck_editor_control"
      assert_select "#part-side-bar p span.ck_editor_control"
      controls = editor_controls
      assert_equal [%w[part_body_content part_body_filter_id], %w[part_side-bar_content part_side-bar_filter_id]],
                   controls.map { _1.values_at("textarea", "select") }
      controls.each do |control|
        assert_select "textarea##{control["textarea"]}"
        assert_select "select##{control["select"]}"
      end
    end

    test "the control carries the site's editor settings" do
      Radiant::Config["ck_editor.contents_css"] = "/css/2019-shared-with-ckeditor.css"
      Radiant::Config["ck_editor.special_characters"] = "ā Ā ē Ē ✓ ā"
      get "/admin/pages/#{@page.id}/edit"
      control = editor_controls.first
      assert_equal "/css/2019-shared-with-ckeditor.css", control["contents-css"]
      assert_equal %w[ā Ā ē Ē ✓], JSON.parse(control["special-characters"])
    end

    test "the control carries the words for Radius tags' labels and code boxes" do
      get "/admin/pages/#{@page.id}/edit"
      words = JSON.parse(editor_controls.first["radius-words"])
      used = File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/radius_plugin.js")).scan(/words\.(\w+)/).flatten.uniq
      assert_equal used.sort, words.keys.sort
      assert_equal "Type one Radius tag, such as <r:title />.", words["notATag"]
    end

    test "the control carries what the Add from the site forms need" do
      get "/admin/pages/#{@page.id}/edit"
      forms = JSON.parse(editor_controls.first["forms"])
      assert_equal "Add from the site", forms["words"]["button"]
      assert_equal %w[code around detail find list only outline snippet text].sort, forms["words"]["forms"].keys.sort
      source = File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/forms.js"))
      orders = source[/ORDERS = \[(.*)\]/, 1].scan(/"/).size / 2
      assert_equal [orders, orders], forms["words"].values_at("orders", "sorted").map(&:size)
      # The tags here are Radiant's and the reader's: there are no snippets.
      assert_equal ["truncated"], forms["tags"]
      assert_equal [], forms["snippets"]
      assert_equal "/admin/reference/tags", forms["tagsUrl"]
      used = %w[forms forms_plugin form_fields extension_forms frames_plugin].flat_map do |name|
        File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/#{name}.js")).scan(/(?<!links\.)(?<!radius\.)\bwords\.(\w+)/).flatten
      end
      # These are given whole, or taken apart, rather than by name.
      whole = %w[and who or]
      assert_equal forms["words"].keys.sort - whole, (used.uniq & forms["words"].keys).sort - whole
    end

    test "another extension's form comes with its words and lists, where its tag is" do
      RadiantCkEditorFilter.list("trees") { [[3, "Rimu"], [4, "Kauri", 1]] }
      RadiantCkEditorFilter.list("none") { [] }
      form = ->(name, **more) { RadiantCkEditorFilter.form(name, code: "<r:title />", **more) }
      form.("title_form", needs: "title", group: :people, fields: { tree: { type: :menu, list: "trees" } })
      form.("no_tag", needs: %w[title no_such_tag])
      form.("nothing_to_choose", fields: { tree: { type: :menu, list: "none" } })
      form.("may_be_blank", fields: { tree: { type: :menu, list: "none", blank: true } })
      I18n.backend.store_translations(:en, site_forms: { title_form: { name: "A title", said: "its title" } })
      get "/admin/pages/#{@page.id}/edit"
      forms = JSON.parse(editor_controls.first["forms"])
      ours = forms["extensions"].select { %w[title_form no_tag nothing_to_choose may_be_blank].include?(_1["name"]) }
      assert_equal %w[title_form may_be_blank], ours.map { _1["name"] }
      assert_equal ["people", "<r:title />", { "name" => "A title", "about" => "", "said" => "its title" }], ours.first.values_at("group", "code", "words")
      assert_equal "May be blank", ours.last["words"]["name"]
      assert_equal [[3, "Rimu"], [4, "Kauri", 1]], forms["lists"]["trees"]
    ensure
      %w[title_form no_tag nothing_to_choose may_be_blank].each { RadiantCkEditorFilter.forms.delete(_1) }
      %w[trees none].each { RadiantCkEditorFilter.lists.delete(_1) }
    end

    test "the tags the site has come with their words, for the outline" do
      get "/admin/pages/#{@page.id}/edit"
      forms = JSON.parse(editor_controls.first["forms"])
      kinds = forms["outline"]["kinds"].index_by { _1["name"] }
      assert_equal "/admin/ck_editor/preview?page_id=#{@page.id}", forms["previewUrl"]
      assert_includes kinds.keys, "children:each"
      assert_not_includes kinds.keys, "related_pages:each", "the relations extension isn't here"
      assert_includes forms["outline"]["names"], "unless_children"
      kinds.each do |name, kind|
        assert kind["words"].values_at("name", "said").all?(String), name
        assert kind["words"]["said_not"], name if kind["opposite"]
        assert_equal kind["fields"].keys.sort, (kind["words"]["fields"] || {}).keys.sort, name
      end
      used = File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/outline_form.js")).scan(/words\.(\w+)/).flatten
      missing = used.uniq - forms["words"]["outline"].keys - %w[outline sorted forms editCode remove writes fields place save insertButton name]
      assert_empty missing
    end

    test "every tag described for Radiant has words in English" do
      assert(RadiantCkEditorFilter.tags.values.all? { I18n.t(_1[:words], default: nil).is_a?(Hash) })
    end

    test "a tag that isn't described properly is refused when it's added" do
      assert_raises(ArgumentError) { RadiantCkEditorFilter.tag("wrong", job: :dance) }
      assert_raises(ArgumentError) { RadiantCkEditorFilter.tag("wrong", job: :show, fields: { a: { type: :colour } }) }
      assert_raises(ArgumentError) { RadiantCkEditorFilter.tag("wrong", job: :show, where: :page) }
      assert_not RadiantCkEditorFilter.tags.key?("wrong")
    end

    test "a form that isn't described properly is refused when it's added" do
      assert_raises(ArgumentError) { RadiantCkEditorFilter.form("wrong", code: "", group: :elsewhere) }
      assert_raises(ArgumentError) { RadiantCkEditorFilter.form("wrong", code: "", fields: { a: { type: :colour } }) }
      assert_raises(ArgumentError) { RadiantCkEditorFilter.form("wrong", code: "", blocks: true) }
      assert_not RadiantCkEditorFilter.forms.key?("wrong")
    end

    test "somebody who can't add Radius tags has no menu for them" do
      Page.define_method(:editable_by_reader?) { |_| true }
      ::User.create!(name: "Editor", login: "editor", email: "editor@example.nz", password: "Rimu-2026", password_confirmation: "Rimu-2026")
      forms = -> { get("/admin/pages/#{@page.id}/edit") && JSON.parse(editor_controls.first["forms"]) }
      assert forms.call["words"], "an administrator"
      post "/admin/login", params: { username_or_email: "editor", password: "Rimu-2026" }
      assert_equal({ "limited" => true }, forms.call)
    ensure
      Page.remove_method(:editable_by_reader?)
    end

    test "the control carries the words for choosing and adding files" do
      get "/admin/pages/#{@page.id}/edit"
      words = JSON.parse(editor_controls.first["files-words"])
      used = File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/files_plugin.js")).scan(/words\.(choose|adding|close)/).flatten.uniq
      assert_equal used.sort, words.keys.sort
      assert_equal "Picture or file from Assets", words["choose"]
    end

    test "the control carries the words for links, and where pages are found if the site can" do
      get "/admin/pages/#{@page.id}/edit"
      links = JSON.parse(editor_controls.first["links"])
      used = File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/links_plugin.js")).scan(/words\.(\w+)/).flatten.uniq
      assert_equal used.sort, links["words"].keys.sort
      assert_equal "Page %{id}", links["words"]["numbered"], "the page's number is put in by the script"
      assert_nil links["pagesUrl"], "without the Page Finder extension"
      refute links["absolute"]
      assert_equal [], links["hosts"]
      Radiant::Config["site.host"] = "www.example.org"
      get "/admin/pages/#{@page.id}/edit"
      assert_equal ["www.example.org"], JSON.parse(editor_controls.first["links"])["hosts"]
      view = ApplicationController.new.tap { _1.request = ActionDispatch::TestRequest.create }.view_context
      view.define_singleton_method(:admin_find_page_path) { |format:| "/admin/pages/find.#{format}" }
      assert_match "/admin/pages/find.json", view.render("radiant_ck_editor_filter/editor", textarea: "a", select: "b")
    end

    test "the control carries the words for pasting" do
      get "/admin/pages/#{@page.id}/edit"
      words = JSON.parse(editor_controls.first["paste-words"])
      assert_equal "Paste", words["button"]
      assert_equal [%w[about name next]] * 2, words.values_at("formatted", "words").map { _1.keys.sort }
    end

    test "the control carries the words for the word count" do
      get "/admin/pages/#{@page.id}/edit"
      assert_equal({ "one" => "1 word", "other" => "%{count} words" }, JSON.parse(editor_controls.first["word-count-words"]))
    end

    test "the control carries the site's table styles" do
      Radiant::Config["ck_editor.table_styles"] = "px1, Floating box = px1 floatbox"
      get "/admin/pages/#{@page.id}/edit"
      tables = JSON.parse(editor_controls.first["tables"])
      assert_equal [{ "name" => "px1", "classes" => ["px1"] }, { "name" => "Floating box", "classes" => %w[px1 floatbox] }], tables["styles"]
      assert_equal %w[clean none style], tables["words"].keys.sort
    end

    test "with no settings, no stylesheet and no extra characters" do
      get "/admin/pages/#{@page.id}/edit"
      control = editor_controls.first
      assert_equal "", control["contents-css"]
      assert_equal [], JSON.parse(control["special-characters"])
      assert_equal [], JSON.parse(control["tables"])["styles"]
    end

    test "the editor's styles come once in the head, and its scripts through the importmap" do
      get "/admin/pages/#{@page.id}/edit"
      assert_select "head link[rel=stylesheet][href*='ckeditor5/ckeditor5']", 1
      importmap = JSON.parse(css_select("script[type=importmap]").first.text)["imports"]
      assert_match %r{/ckeditor5/ckeditor5(-\w+)?\.js\z}, importmap.fetch("ckeditor5")
      assert_match %r{/radiant_ck_editor_filter/editor(-\w+)?\.js\z}, importmap.fetch("radiant_ck_editor_filter/editor")
      assert_match %r{/radiant_ck_editor_filter/radius(-\w+)?\.js\z}, importmap.fetch("radiant_ck_editor_filter/radius")
      assert_match %r{/radiant_ck_editor_filter/radius_plugin(-\w+)?\.js\z}, importmap.fetch("radiant_ck_editor_filter/radius_plugin")
      assert_match %r{/radiant_ck_editor_filter/files_plugin(-\w+)?\.js\z}, importmap.fetch("radiant_ck_editor_filter/files_plugin")
      assert_match %r{/radiant_ck_editor_filter/links_plugin(-\w+)?\.js\z}, importmap.fetch("radiant_ck_editor_filter/links_plugin")
      %w[paste paste_plugin surroundings source_plugin tables tables_plugin extras_plugin forms forms_plugin extension_forms frames_plugin].each do |name|
        assert_match %r{/radiant_ck_editor_filter/#{name}(-\w+)?\.js\z}, importmap.fetch("radiant_ck_editor_filter/#{name}")
      end
      assert_match %r{/controllers/ck_editor_controller(-\w+)?\.js\z}, importmap.fetch("controllers/ck_editor_controller")
    end

    test "Div is added before the box lists its choices, and isn't a heading option, which would lose other divs" do
      editor = File.read(Engine.root.join("app/javascript/radiant_ck_editor_filter/editor.js"))
      plugins = editor[/plugins: \[(.*?)\]/m, 1].scan(/\w+/)
      assert_operator plugins.index("SiteDivs"), :<, plugins.index("Heading")
      assert_no_match(/view: "div"/, editor)
    end

    test "the editor's script isn't preloaded: the controller loads it when an editor starts" do
      get "/admin/pages"
      assert_response :success
      assert_select "link[rel=modulepreload][href*='controllers/ck_editor_controller']", 1
      assert_select "link[rel=modulepreload][href*='ckeditor5']", 0
      assert_select "link[rel=modulepreload][href*='radiant_ck_editor_filter/']", 0
      assert_select "link[rel=stylesheet][href*='ckeditor5']", 0
    end

    test "the editor's script, styles and controller are served" do
      get "/admin/pages/#{@page.id}/edit"
      importmap = JSON.parse(css_select("script[type=importmap]").first.text)["imports"]
      stylesheet = css_select("head link[href*='ckeditor5/ckeditor5']").first["href"]
      paths = importmap.values_at("ckeditor5", "radiant_ck_editor_filter/editor", "radiant_ck_editor_filter/radius",
                                  "radiant_ck_editor_filter/radius_plugin", "radiant_ck_editor_filter/files_plugin", "radiant_ck_editor_filter/links_plugin",
                                  "radiant_ck_editor_filter/paste", "radiant_ck_editor_filter/paste_plugin",
                                  "radiant_ck_editor_filter/tables", "radiant_ck_editor_filter/tables_plugin", "radiant_ck_editor_filter/extras_plugin",
                                  "controllers/ck_editor_controller") << stylesheet
      paths.each do |path|
        get path
        assert_response :success, path
      end
      get importmap.fetch("radiant_ck_editor_filter/editor")
      assert_includes response.body, 'from "ckeditor5"'
      assert_includes response.body, 'from "radiant_ck_editor_filter/radius_plugin"'
      get importmap.fetch("controllers/ck_editor_controller")
      assert_includes response.body, 'import("radiant_ck_editor_filter/editor")'
      refute_match(/["']ckeditor5["']/, response.body, "the controller doesn't load CKEditor itself")
    end

    test "a new page's parts have the control too" do
      Radiant::Config["defaults.page.parts"] = "body, extended"
      get "/admin/pages/#{@page.id}/children/new"
      assert_response :success
      assert_equal %w[part_body_content part_extended_content], editor_controls.map { _1["textarea"] }
      editor_controls.each { assert_select "textarea##{_1["textarea"]}" }
    end

    test "a page saved with the filter keeps the editor's text as written" do
      html = %(<p>Tēnā koe</p>\n<r:children:each><r:title /></r:children:each>)
      part = @page.parts.find_by(name: "body")
      patch "/admin/pages/#{@page.id}", params: { page: { title: "Home", slug: "/", breadcrumb: "Home",
                                                          parts_attributes: { "0" => { id: part.id, name: "body", filter_id: "CKEditor", content: html } } } }
      assert_response :redirect
      assert_equal html, part.reload.content
      assert_equal "CKEditor", part.filter_id
    end
  end
end
