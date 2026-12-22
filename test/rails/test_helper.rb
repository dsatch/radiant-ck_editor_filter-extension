# Boots Radiant, from the radiant gem, with the reader extension and this
# one loaded, on an empty database. The database is a file in a temporary
# folder (an in-memory one would be a separate database for each
# connection), removed when the tests finish.
require "tmpdir"
require "fileutils"
ENV["RAILS_ENV"] = "test"
database_dir = Dir.mktmpdir("radiant_ck_editor_filter_test")
at_exit { FileUtils.remove_entry(database_dir) }
ENV["DATABASE_URL"] = "sqlite3:#{database_dir}/test.sqlite3"

radiant = Gem.loaded_specs.fetch("radiant").full_gem_path
require File.join(radiant, "config/environment")

# Radiant's tables, then the reader's. Rails' own test schema upkeep is
# turned off, since it would reload Radiant's schema.rb over them.
ActiveRecord.maintain_test_schema = false
ActiveRecord::Schema.verbose = false
ActiveRecord::Migration.verbose = false
load File.join(radiant, "db/schema.rb")
# Loading the schema records as run every migration Rails can see up to the
# schema's version; take the reader's back off, so they run.
schema_migrations = ActiveRecord::SchemaMigration.new(ActiveRecord::Base.connection_pool)
migrations = ActiveRecord::MigrationContext.new(RadiantReader::Engine.root.join("db/migrate").to_s)
migrations.migrations.each { schema_migrations.delete_version(_1.version.to_s) }
migrations.migrate

require "rails/test_help"

# Radiant keeps its settings in the cache, and a file in its own tmp folder
# to say when they change. Test runs at the same time would share both, and
# read each other's settings.
Rails.cache = ActiveSupport::Cache::MemoryStore.new
Radiant::Config.define_singleton_method(:cache_path) { database_dir }

# Radiant caches settings outside the database, so a test's rollback
# doesn't undo them: each test starts from the database's settings.
ActiveSupport::TestCase.setup { Radiant::Config.initialize_cache }

module RadiantCkEditorFilter
  # Signing in to Radiant's admin. Test credentials, made here.
  module AdminPages
    def admin_sign_in
      ::User.create!(name: "Admin", login: "admin", email: "admin@example.nz", password: "Rimu-2026",
                     password_confirmation: "Rimu-2026", admin: true)
      post "/admin/login", params: { username_or_email: "admin", password: "Rimu-2026" }
      assert_response :redirect, "signed in to the admin"
    end

    # The editor's control on the page: the text box and filter select it
    # watches, and the settings it carries.
    def editor_controls
      css_select("span.ck_editor_control[data-controller=ck-editor]").map do |span|
        span.attributes.to_h { |name, attr| [name.delete_prefix("data-ck-editor-").delete_suffix("-value"), attr.value] }
      end
    end
  end
end
