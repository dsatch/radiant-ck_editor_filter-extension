require "rails/test_helper"

module RadiantCkEditorFilter
  # The editor on the reader extension's message form, as NZFFA's
  # _ck_editor_hooks partial added it.
  class MessageEditorTest < ActionDispatch::IntegrationTest
    include AdminPages

    setup { admin_sign_in }

    test "the message form has the editor's control, for the body and its filter" do
      message = RadiantReader::Message.create!(subject: "Field day", body: "<p>Come</p>", filter_id: "CKEditor")
      get "/admin/readers/messages/#{message.id}/edit"
      assert_response :success
      assert_equal [%w[message_body message_filter_id]], editor_controls.map { _1.values_at("textarea", "select") }
      assert_select "textarea#message_body"
      assert_select "select#message_filter_id option[selected]", "CKEditor"
      assert_select "head link[rel=stylesheet][href*='ckeditor5/ckeditor5']", 1
    end

    test "links to pages are given the site's address, as the message is read elsewhere" do
      get "/admin/readers/messages/new"
      assert JSON.parse(editor_controls.first["links"])["absolute"]
    end

    test "messages have no Add from the site, as its tags are for pages" do
      get "/admin/readers/messages/new"
      assert_equal({}, JSON.parse(editor_controls.first["forms"]))
    end

    test "a new message has it too" do
      get "/admin/readers/messages/new"
      assert_response :success
      assert_equal [%w[message_body message_filter_id]], editor_controls.map { _1.values_at("textarea", "select") }
    end
  end
end
