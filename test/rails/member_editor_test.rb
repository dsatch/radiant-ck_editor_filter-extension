require "rails/test_helper"

module RadiantCkEditorFilter
  # The small editor's partial, and what's kept of the text it sends.
  class MemberEditorTest < ActionDispatch::IntegrationTest
    def clean(html) = MemberText.clean(html)

    test "what the buttons make is kept" do
      html = '<p>Hi <strong>all</strong>, <i>see</i> <u>this</u>:<br>x&nbsp;y</p><ul><li>One<ol><li>Two</li></ol></li></ul>' \
             '<p><a href="https://x.nz/?a=1&amp;b=2">x</a> <a href="mailto:a@x.nz">a</a></p>'
      assert_equal html, clean(html)
      assert_equal html, clean(clean(html))
    end

    test "nothing else is" do
      { '<p onclick="x()" style="color:red" class="a" id="b">Hi</p>' => "<p>Hi</p>",
        '<h1>Hi</h1><img src="x" onerror="alert(1)">' => "Hi",
        '<p>a<!-- <r:title /> -->b</p>' => "<p>ab</p>",
        '<a href="javascript:alert(1)">x</a>' => "<a>x</a>",
        "<a href=\" java\nscript:alert(1)\">x</a>" => "<a>x</a>",
        '<a href="data:text/html,x">x</a>' => "<a>x</a>",
        '<a href="/admin">x</a>' => "<a>x</a>",
        '<a href="https://x.nz" target="_blank" onmouseover="x()">x</a>' => '<a href="https://x.nz">x</a>' }.each do |given, kept|
        assert_equal kept, clean(given), given
      end
      %w[script style iframe svg math form object].each do |name|
        refute_match(/<#{name}/i, clean("<p>x</p><#{name}><p>y</#{name}>"))
      end
    end

    test "no Radius tag survives, wherever it's put" do
      tag = "<r:find url='/members'><r:title /></r:find>"
      escaped = ERB::Util.html_escape(tag)
      ["<p>#{tag}x</p>", "<p>#{escaped}</p>", "<a href=\"https://x.nz/#{tag}\">x</a>", "<a href=\"https://x.nz/#{escaped}\">x</a>",
       "<a href='https://x.nz/<r:title />'>x</a>", "<p title=\"#{tag}\">x</p>", "<!--#{tag}-->x", "<<r:title />r:title />x",
       "<p><r:title</p>x", "<R:title />x", "<script>#{tag}</script>x", "<svg><title>#{tag}</title></svg>x"].each do |given|
        refute_match %r{</?\w+:}, clean(given), given
        assert_equal clean(given), clean(clean(given)), "the same the second time: #{given}"
      end
      assert_match %r{\A<a href="https://x.nz/%3Cr:title[^"<>]*%3E">x</a>\z}, clean("<a href='https://x.nz/<r:title />'>x</a>")
      assert_equal "<p>#{CGI.unescapeHTML(escaped).gsub("<", "&lt;").gsub(">", "&gt;")}</p>", clean("<p>#{escaped}</p>"), "shown as typed"
    end

    test "web addresses in the text become links, once" do
      link = '<a href="https://x.nz/?a=1&amp;copy=2">https://x.nz/?a=1&amp;copy=2</a>'
      html = "<p>a &amp; b (#{link}), <strong>#{link}</strong>. &lt;r:title /&gt;</p>"
      assert_equal html, clean("<p>a &amp; b (https://x.nz/?a=1&amp;copy=2), <strong>https://x.nz/?a=1&amp;copy=2</strong>. &lt;r:title /&gt;</p>")
      assert_equal html, clean(html)
      assert_equal '<p><a href="https://x.nz/">see https://y.nz</a></p>', clean('<p><a href="https://x.nz/">see https://y.nz</a></p>')
      refute_match(/<r:/, clean("<p>https://x.nz/&lt;r:title /&gt;</p>"))
    end

    test "an empty editor gives nothing" do
      [nil, "", "<p>&nbsp;</p>", "<p><br></p>", "<ul><li> </li></ul>", "<img src=x>"].each { assert_equal "", clean(_1) }
    end

    test "the filter cleans, and is among Radiant's" do
      assert_equal "<p>x</p>", TextFilter.find_descendant("Formatted Text").filter("<p onclick='x'><r:title />x</p>")
    end

    test "the partial and the script and styles it names" do
      html = ApplicationController.render(partial: "radiant_ck_editor_filter/member_editor",
                                          locals: { textarea: "message_body", flag: "formatted", html: '<p>"Hi"</p>', note: "body_note" })
      page = Nokogiri::HTML5.fragment(html)
      control = page.at("[data-member-editor]")
      assert_equal ["message_body", "formatted", '<p>"Hi"</p>', "body_note"], %w[textarea flag html note].map { control["data-#{_1}"] }
      [control["data-ckeditor"], page.at("script[type=module]")["src"], page.at("link")["href"]].each do |path|
        get path
        assert_response :success, path
      end
      get page.at("script[type=module]")["src"]
      refute_match(/^import /, response.body, "it needs no importmap")
      bare = ApplicationController.render(partial: "radiant_ck_editor_filter/member_editor", locals: { textarea: "b", flag: "f" })
      bare = Nokogiri::HTML5.fragment(bare).at("[data-member-editor]")
      assert_nil bare["data-html"]
      assert_nil bare["data-rich"]
      rich = ApplicationController.render(partial: "radiant_ck_editor_filter/member_editor", locals: { textarea: "b", flag: "f", rich: true })
      rich = Nokogiri::HTML5.fragment(rich).at("[data-member-editor]")
      assert rich["data-rich"]
      assert_empty rich.attributes.keys.grep(/upload/)
      upload = { url: "/pictures", types: %w[jpeg png] }
      html = ApplicationController.render(partial: "radiant_ck_editor_filter/member_editor", locals: { textarea: "b", flag: "f", rich: true, upload: })
      control = Nokogiri::HTML5.fragment(html).at("[data-member-editor]")
      assert_equal ["/pictures", "jpeg png"], [control["data-upload"], control["data-upload-types"]]
      assert_predicate control["data-upload-token"], :present?
    end
  end
end
