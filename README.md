# zoo

给 AI agent 用的技能库。每个技能是一个带 `SKILL.md` 的目录，整库放在 Git 里。

网页上可以浏览技能、看正文。命令行把技能下载到自己的项目，库有更新时再同步。要改某个技能，在库的分支上提交，然后发起评审。

A Git library of agent skills: browse, download, sync, and propose changes.

## 浏览

打开网页，从列表进入一个技能，查看它的文件和正文。评审页用来处理别人提交的修改。

## 下载到项目里

在项目目录执行：

```bash
zoo skills download --name zoo-cli --dir .agents/skills
zoo sync --dir .agents/skills
```

`--dir` 决定文件写到哪里。本地目录和技能库相同：含有 `SKILL.md` 的文件夹是一个技能，上一级是分类。

```text
.agents/skills/
  tooling/
    zoo-cli/
      SKILL.md
```

`--all` 会下载库里的全部技能。

## 提交修改

在技能库的分支上改对应目录并提交，然后：

```bash
zoo pr propose --skill zoo-cli --branch tune/readme --title "改介绍"
```

评审针对技能库里这个分支上的提交。

## 从源码运行

`zoo` 还没有发布到 npm。在本机启动网页、服务和命令行，见 [开发说明](docs/development.md)。
