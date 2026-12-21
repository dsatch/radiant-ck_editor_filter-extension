source "https://rubygems.org"

gemspec name: "radiant_ck_editor_filter"

# Radiant on Rails 8, from the fork's integration branch (upstream rails8
# plus the fork's open pull requests; see its .integration/README.md).
# Radiant isn't on rubygems.org as a Rails 8 gem yet. To use a local
# checkout instead: bundle config set --local local.radiant ../radiant
gem "radiant", github: "dsatch/radiant", branch: "integration"
# The message form's editor, when the reader extension is installed: the
# tests load the reader gem, and the layouts gem it needs, from their
# rails8 branches.
gem "radiant_reader", github: "dsatch/radiant-reader-extension", branch: "rails8"
gem "radiant_layouts", github: "dsatch/radiant-share-layouts-extension", branch: "rails8"
gem "sqlite3", ">= 2.1"

gem "minitest", "~> 5.25"
gem "rake"
