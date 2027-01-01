require "rails/test_helper"

module RadiantCkEditorFilter
  # The ck_editor.* settings on Radiant's settings page.
  class SettingsTest < ActionDispatch::IntegrationTest
    include AdminPages

    setup { admin_sign_in }

    test "the settings are defined, blank by default" do
      Settings::KEYS.each do |key|
        definition = Radiant::Config.definitions[key]
        refute_nil definition, key
        assert definition.allow_blank?, key
      end
    end

    # Radiant's list of languages, on a user's page, reads every wording file
    # and stops at YAML's aliases.
    test "a user can be edited with the extension installed" do
      ["/admin/preferences/edit", "/admin/users/#{User.find_by!(admin: true).id}/edit"].each do |path|
        get path
        assert_response :success, path
      end
    end

    test "the settings page shows them, and its edit form changes them" do
      get "/admin/configuration"
      assert_response :success
      assert_select "#config h4", "CKEditor"
      Settings::KEYS.each { assert_select "#config [id='#{_1.gsub(/\W/, '_')}']" }

      get "/admin/configuration/edit"
      assert_response :success
      assert_select "fieldset#ck_editor_settings legend", "CKEditor"
      assert_select "fieldset#ck_editor_settings input[name='config[ck_editor.contents_css]']"
      assert_select "fieldset#ck_editor_settings input[name='config[ck_editor.special_characters]']"
      assert_select "fieldset#ck_editor_settings input[name='config[ck_editor.table_styles]']"

      put "/admin/configuration", params: { config: { "ck_editor.contents_css" => "/css/site.css", "ck_editor.special_characters" => "ā ✓" } }
      assert_response :redirect
      assert_equal "/css/site.css", Radiant::Config["ck_editor.contents_css"]
      assert_equal "ā ✓", Radiant::Config["ck_editor.special_characters"]
    end
  end
end
